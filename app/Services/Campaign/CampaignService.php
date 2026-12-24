<?php

namespace App\Services\Campaign;

use App\Enums\CampaignStatus;
use App\Enums\CampaignType;
use App\Enums\DocumentType;
use App\Enums\DocumentVisibility;
use App\Enums\ExtensionStatus;
use App\Models\Campaign;
use App\Models\Document;
use App\Models\ExtensionRequest;
use App\Models\Organization;
use App\Models\User;
use App\Notifications\CampaignReviewed;
use App\Services\Audit\AuditLogger;
use App\Services\Chain\ChainIngestor;
use App\Services\Chain\TransactionVerifier;
use App\Services\Files\DocumentStorage;
use App\Services\Rates\EthMyrRateService;
use App\Services\Trust\TrustScoreService;
use App\Support\Wei;
use Brick\Math\BigDecimal;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Campaign lifecycle up to going live on-chain (W2, FR-CC-01 to FR-CC-15). */
class CampaignService
{
    public function __construct(
        private readonly DocumentStorage $storage,
        private readonly AuditLogger $audit,
        private readonly EthMyrRateService $rates,
        private readonly TransactionVerifier $verifier,
        private readonly ChainIngestor $ingestor,
        private readonly TrustScoreService $trust,
    ) {}

    // ------------------------------------------------------------------
    // Fundraiser: drafts
    // ------------------------------------------------------------------

    /** @param  array<string, mixed>  $data  validated StoreCampaignRequest data */
    public function createDraft(Organization $organization, array $data): Campaign
    {
        return DB::transaction(function () use ($organization, $data) {
            $campaign = new Campaign;
            $campaign->organization()->associate($organization);
            $this->fillPlan($campaign, $data);

            return $campaign->fresh(['stages', 'items']);
        });
    }

    /** Draft or rejected: every field may change. */
    public function updateDraft(Campaign $campaign, array $data): Campaign
    {
        return DB::transaction(function () use ($campaign, $data) {
            $campaign->stages()->delete();
            $campaign->items()->delete();
            $this->fillPlan($campaign, $data);

            return $campaign->fresh(['stages', 'items']);
        });
    }

    /** Live campaign: only title and description, each change recorded (FR-CC-09). */
    public function editLive(Campaign $campaign, User $user, array $data): Campaign
    {
        DB::transaction(function () use ($campaign, $user, $data) {
            foreach (['title', 'description'] as $field) {
                if (array_key_exists($field, $data) && $data[$field] !== $campaign->{$field}) {
                    $campaign->edits()->create([
                        'user_id' => $user->id,
                        'field' => $field,
                        'old_value' => $campaign->{$field},
                        'new_value' => $data[$field],
                    ]);
                    $campaign->{$field} = $data[$field];
                }
            }
            $campaign->save();
        });

        return $campaign;
    }

    public function addDocument(Campaign $campaign, User $user, DocumentType $type, UploadedFile $file): Document
    {
        $live = $campaign->status->isLive();

        if ($live && $type === DocumentType::CampaignSupport) {
            throw ValidationException::withMessages(['type' => 'Supporting documents are locked after approval.']);
        }

        if ($type === DocumentType::GalleryImage && $campaign->documentsOfType($type)->count() >= 5) {
            throw ValidationException::withMessages(['file' => 'A campaign can have at most 5 gallery images.']);
        }

        if ($type === DocumentType::CoverImage) {
            $campaign->documentsOfType($type)->delete();
        }

        // Supporting documents may hold personal data: private, hash public (Q73).
        $visibility = $type === DocumentType::CampaignSupport ? DocumentVisibility::Private : DocumentVisibility::Public;
        $document = $this->storage->store($file, $campaign, $type, $visibility, $user);

        if ($live) {
            $campaign->edits()->create([
                'user_id' => $user->id,
                'field' => $type->value,
                'new_value' => $document->original_name,
            ]);
        }

        return $document;
    }

    /** draft|rejected -> pending_review, after all business checks (FR-CC-04, FR-CC-05). */
    /**
     * Q105: remove a file uploaded by mistake while the campaign is still a draft
     * (or rejected). After approval the files are fixed by the on-chain docsHash.
     */
    public function removeDocument(Campaign $campaign, Document $document): void
    {
        if ($document->documentable_type !== $campaign->getMorphClass() || (int) $document->documentable_id !== $campaign->id) {
            throw new ModelNotFoundException;
        }

        $this->storage->delete($document);
    }

    public function submit(Campaign $campaign, User $fundraiser): Campaign
    {
        $organization = $campaign->organization;
        $errors = [];

        if (! $organization->isVerified() || $organization->expiry_date->endOfDay()->isPast()) {
            $errors['organization'] = 'Your organisation must be verified with a valid registration.';
        }

        if (! $fundraiser->wallet_address) {
            $errors['wallet'] = 'Link the wallet that will receive the funds first.';
        }

        if (! $campaign->documentsOfType(DocumentType::CoverImage)->exists()) {
            $errors['cover_image'] = 'Upload a cover image.';
        }

        if (! $campaign->documentsOfType(DocumentType::CampaignSupport)->exists()) {
            $errors['documents'] = 'Upload at least one supporting document.';
        }

        $limit = config('crowdchain.limits.active_campaigns')[$campaign->type->value];
        $occupied = $organization->campaigns()
            ->where('type', $campaign->type)
            ->whereIn('status', CampaignStatus::occupying())
            ->whereKeyNot($campaign->id)
            ->count();

        if ($occupied >= $limit) {
            $errors['limit'] = "You can only have {$limit} active {$campaign->type->value} campaign(s) at a time.";
        }

        if ($campaign->type === CampaignType::Weekly && $campaign->start_date->lte(today(config('crowdchain.timezone')))) {
            $errors['start_date'] = 'The first release date has passed. Choose a later date.';
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        $campaign->forceFill([
            'status' => CampaignStatus::PendingReview,
            'rejection_reason' => null,
            'submitted_at' => now(),
        ])->save();

        return $campaign;
    }

    // ------------------------------------------------------------------
    // Admin: review and on-chain creation
    // ------------------------------------------------------------------

    public function reject(User $admin, Campaign $campaign, string $reason): Campaign
    {
        $this->assertStatus($campaign, CampaignStatus::PendingReview);

        $campaign->forceFill(['status' => CampaignStatus::Rejected, 'rejection_reason' => $reason])->save();
        $this->audit->record($admin, 'campaign.rejected', $campaign, $reason);
        $campaign->organization->user->notify(new CampaignReviewed($campaign));

        return $campaign;
    }

    /**
     * Converts RM to wei at the current rate, fixes the deadline/schedule and
     * returns the exact createCampaign() arguments for the admin's MetaMask
     * (FR-CC-07, D-40). The values are stored so the confirmation can be
     * checked against them.
     *
     * @return array<string, mixed>
     */
    public function prepareCreation(Campaign $campaign): array
    {
        $this->assertStatus($campaign, CampaignStatus::PendingReview);
        $campaign->load(['stages', 'organization.user', 'documents']);

        $wallet = $campaign->organization->user->wallet_address;
        if (! $wallet) {
            throw ValidationException::withMessages(['wallet' => 'The fundraiser has no linked wallet.']);
        }

        $rate = $this->rates->myrPerEth();
        $stages = $campaign->stages;

        DB::transaction(function () use ($campaign, $rate, $stages) {
            if ($campaign->type === CampaignType::Weekly) {
                $weekly = Wei::fromMyr($campaign->weekly_amount_myr, $rate);
                $stages->each(fn ($s) => $s->forceFill(['amount_wei' => $weekly])->save());
                $deadline = $stages->last()->release_at;

                if ($stages->first()->release_at->isPast()) {
                    throw ValidationException::withMessages(['start_date' => 'The first release date has passed. Ask the fundraiser to choose a later date.']);
                }
            } else {
                $goal = Wei::fromMyr($campaign->goal_myr, $rate);
                $allocated = '0';
                foreach ($stages as $i => $stage) {
                    $amount = $i === $stages->count() - 1
                        ? Wei::sub($goal, $allocated)            // last stage absorbs rounding
                        : Wei::fromMyr($stage->amount_myr, $rate);
                    $allocated = Wei::add($allocated, $amount);
                    $stage->forceFill(['amount_wei' => $amount])->save();
                }
                $deadline = now()->addDays($campaign->duration_days);
            }

            $campaign->forceFill([
                'rate_myr_per_eth' => $rate,
                'goal_wei' => Wei::add(...$stages->map(fn ($s) => (string) $s->amount_wei)->all()),
                'deadline_at' => $deadline,
                'docs_hash' => $this->docsHash($campaign),
            ])->save();
        });

        $campaign->refresh()->load('stages');

        return [
            'id' => $campaign->id,
            'fundraiser' => $wallet,
            'ctype' => $campaign->type->onChain(),
            'deadline' => $campaign->deadline_at->getTimestamp(),
            'amounts' => $campaign->stages->map(fn ($s) => (string) $s->amount_wei)->all(),
            'times' => $campaign->type === CampaignType::Weekly
                ? $campaign->stages->map(fn ($s) => $s->release_at->getTimestamp())->all()
                : [],
            'docs_hash' => $campaign->docs_hash,
            'goal_wei' => $campaign->goal_wei,
            'rate_myr_per_eth' => $campaign->rate_myr_per_eth,
        ];
    }

    /** The admin signed createCampaign(); verify it on-chain before going live. */
    public function confirmCreation(User $admin, Campaign $campaign, string $txHash): Campaign
    {
        $this->assertStatus($campaign, CampaignStatus::PendingReview);

        $result = $this->verifier->verify($txHash, 'CampaignCreated');
        $created = collect($result['events'])->firstWhere('event', 'CampaignCreated')['args'];

        $expected = [
            'id' => (string) $campaign->id,
            'fundraiser' => strtolower($campaign->organization->user->wallet_address),
            'goal' => (string) $campaign->goal_wei,
            'deadline' => (string) $campaign->deadline_at?->getTimestamp(),
            'docsHash' => strtolower((string) $campaign->docs_hash),
        ];

        foreach ($expected as $key => $value) {
            if (strtolower((string) $created[$key]) !== $value) {
                throw ValidationException::withMessages(['tx_hash' => "The on-chain campaign does not match the approved one ({$key})."]);
            }
        }

        $this->ingestor->ingestReceipt($result['receipt']);
        $campaign->refresh();

        $this->audit->record($admin, 'campaign.approved', $campaign, txHash: strtolower($txHash), metadata: [
            'goal_wei' => $campaign->goal_wei,
            'rate_myr_per_eth' => $campaign->rate_myr_per_eth,
        ]);
        $campaign->organization->user->notify(new CampaignReviewed($campaign));

        return $campaign;
    }

    // ------------------------------------------------------------------
    // Extension (D-59, D-121: any number of requests, the fundraiser picks the length)
    // ------------------------------------------------------------------

    public function requestExtension(Campaign $campaign, string $reason, int $days): ExtensionRequest
    {
        $errors = match (true) {
            $campaign->type !== CampaignType::Project => 'Only project campaigns can be extended.',
            $campaign->status !== CampaignStatus::Active => 'Only active campaigns can be extended.',
            $campaign->extensionRequests()->where('status', ExtensionStatus::Pending)->exists() => 'This campaign already has an extension request waiting for the admin.',
            $campaign->deadline_at->isPast() => 'The deadline has already passed.',
            Wei::compare((string) $campaign->raised_wei, (string) $campaign->goal_wei) >= 0 => 'The goal has already been reached.',
            default => null,
        };

        if ($errors) {
            throw ValidationException::withMessages(['extension' => $errors]);
        }

        return $campaign->extensionRequests()->create(['reason' => $reason, 'requested_days' => $days]);
    }

    public function rejectExtension(User $admin, Campaign $campaign, string $reason): ExtensionRequest
    {
        $request = $this->pendingExtension($campaign);
        $request->forceFill([
            'status' => ExtensionStatus::Rejected,
            'rejection_reason' => $reason,
            'reviewed_by' => $admin->id,
            'reviewed_at' => now(),
        ])->save();
        $this->audit->record($admin, 'extension.rejected', $campaign, $reason);

        return $request;
    }

    public function confirmExtension(User $admin, Campaign $campaign, string $txHash): Campaign
    {
        $request = $this->pendingExtension($campaign);
        $result = $this->verifier->verify($txHash, 'DeadlineExtended');
        $event = collect($result['events'])->firstWhere('event', 'DeadlineExtended');

        if ($event['args']['id'] !== (string) $campaign->id) {
            throw ValidationException::withMessages(['tx_hash' => 'This extension is for a different campaign.']);
        }
        if ((int) $event['args']['newDeadline'] !== $this->proposedDeadline($campaign, $request)) {
            throw ValidationException::withMessages(['tx_hash' => 'The new deadline on-chain does not match the requested number of days.']);
        }

        $this->ingestor->ingestReceipt($result['receipt']);
        $request->forceFill(['reviewed_by' => $admin->id, 'reviewed_at' => now()])->save();
        $this->audit->record($admin, 'extension.approved', $campaign, txHash: strtolower($txHash));

        return $campaign->refresh();
    }

    // ------------------------------------------------------------------
    // Under review (D-16, D-17)
    // ------------------------------------------------------------------

    /** Organisation expired or fundraiser suspended: freeze live campaigns. */
    public function placeUnderReview(Organization $organization, ?User $actor, string $reason): int
    {
        $count = 0;

        $organization->campaigns()
            ->whereIn('status', [CampaignStatus::Active, CampaignStatus::Funded])
            ->each(function (Campaign $campaign) use ($actor, $reason, &$count) {
                $campaign->forceFill([
                    'status_before_review' => $campaign->status,
                    'status' => CampaignStatus::UnderReview,
                ])->save();
                $this->audit->record($actor, 'campaign.under_review', $campaign, $reason);
                $count++;
            });

        return $count;
    }

    public function restore(User $admin, Campaign $campaign): Campaign
    {
        $this->assertStatus($campaign, CampaignStatus::UnderReview);

        $campaign->forceFill([
            'status' => $campaign->status_before_review ?? CampaignStatus::Active,
            'status_before_review' => null,
        ])->save();
        $this->audit->record($admin, 'campaign.restored', $campaign);

        return $campaign;
    }

    // ------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------

    private function fillPlan(Campaign $campaign, array $data): void
    {
        $type = CampaignType::from($data['type']);
        $campaign->fill(collect($data)->only(['type', 'title', 'description', 'category'])->all());

        if ($type === CampaignType::Project) {
            $campaign->fill([
                'goal_myr' => $data['goal_myr'],
                'duration_days' => $data['duration_days'],
                'weekly_amount_myr' => null, 'weeks_count' => null, 'release_weekday' => null, 'start_date' => null,
            ])->save();

            foreach (array_values($data['stages']) as $i => $stage) {
                $campaign->stages()->create([
                    'sequence' => $i,
                    'title' => $stage['title'],
                    'description' => $stage['description'] ?? null,
                    'amount_myr' => $stage['amount_myr'],
                    'due_date' => $stage['expected_date'],
                ]);
            }

            return;
        }

        $weeks = (int) $data['weeks_count'];
        $campaign->fill([
            'weekly_amount_myr' => $data['weekly_amount_myr'],
            'weeks_count' => $weeks,
            'release_weekday' => Carbon::parse($data['start_date'])->dayOfWeekIso,
            'start_date' => $data['start_date'],
            'goal_myr' => (string) BigDecimal::of((string) $data['weekly_amount_myr'])->multipliedBy($weeks)->toScale(2),
            'duration_days' => null,
        ])->save();

        $tz = config('crowdchain.timezone');
        for ($i = 0; $i < $weeks; $i++) {
            $date = Carbon::parse($data['start_date'], $tz)->addWeeks($i);
            $campaign->stages()->create([
                'sequence' => $i,
                'title' => 'Week '.($i + 1),
                'amount_myr' => $data['weekly_amount_myr'],
                'due_date' => $date->toDateString(),
                'release_at' => Carbon::parse($date->toDateString().' '.config('crowdchain.weekly_release_time'), $tz)->utc(),
            ]);
        }

        foreach ($data['items'] as $item) {
            $campaign->items()->create($item);
        }
    }

    /** sha256 over the sorted supporting-document hashes -> bytes32 (Q73). */
    private function docsHash(Campaign $campaign): string
    {
        $hashes = $campaign->documentsOfType(DocumentType::CampaignSupport)->pluck('sha256')->sort()->implode('');

        return '0x'.hash('sha256', $hashes);
    }

    /** Unix time of the deadline an approved request moves to: current deadline + requested days. */
    public function proposedDeadline(Campaign $campaign, ExtensionRequest $request): int
    {
        return $campaign->deadline_at->getTimestamp() + $request->requested_days * 86400;
    }

    private function pendingExtension(Campaign $campaign): ExtensionRequest
    {
        $request = $campaign->extensionRequest;

        if (! $request || $request->status !== ExtensionStatus::Pending) {
            throw ValidationException::withMessages(['extension' => 'There is no pending extension request.']);
        }

        return $request;
    }

    private function assertStatus(Campaign $campaign, CampaignStatus $status): void
    {
        if ($campaign->status !== $status) {
            throw ValidationException::withMessages(['status' => "The campaign must be {$status->value} for this action."]);
        }
    }
}
