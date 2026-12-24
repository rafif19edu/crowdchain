<?php

namespace App\Models;

use App\Enums\CampaignCategory;
use App\Enums\CampaignStatus;
use App\Enums\CampaignType;
use App\Enums\CancelCategory;
use App\Enums\DocumentType;
use App\Enums\RiskLevel;
use App\Models\Concerns\HasPublicUlid;
use Database\Factories\CampaignFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * A Project or Weekly Operational campaign (D-18). Its id is reused as the
 * on-chain campaign id (T3). *_wei columns are exact decimal strings.
 */
class Campaign extends Model
{
    /** @use HasFactory<CampaignFactory> */
    use HasFactory, HasPublicUlid, SoftDeletes;

    protected $fillable = [
        'type', 'title', 'description', 'category', 'goal_myr', 'duration_days',
        'weekly_amount_myr', 'weeks_count', 'release_weekday', 'start_date',
    ];

    protected $attributes = [
        'status' => 'draft',
        'raised_wei' => '0',
        'released_wei' => '0',
        'refund_pool_wei' => '0',
    ];

    protected function casts(): array
    {
        return [
            'type' => CampaignType::class,
            'status' => CampaignStatus::class,
            'status_before_review' => CampaignStatus::class,
            'category' => CampaignCategory::class,
            'risk_level' => RiskLevel::class,
            'cancel_category' => CancelCategory::class,
            'start_date' => 'date',
            'deadline_at' => 'datetime',
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
            'funded_at' => 'datetime',
            'completed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'extension_used' => 'boolean',
            'extensions_count' => 'integer',
            'proof_overdue' => 'boolean',
            'trust_breakdown' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Campaign $campaign) {
            $campaign->slug = str($campaign->title)->slug()->limit(160, '')->toString();
        });
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function stages(): HasMany
    {
        return $this->hasMany(CampaignStage::class)->orderBy('sequence');
    }

    public function items(): HasMany
    {
        return $this->hasMany(WeeklyItem::class);
    }

    public function donations(): HasMany
    {
        return $this->hasMany(Donation::class);
    }

    public function refundClaims(): HasMany
    {
        return $this->hasMany(RefundClaim::class);
    }

    public function updates(): HasMany
    {
        return $this->hasMany(ProgressUpdate::class);
    }

    public function proofs(): HasManyThrough
    {
        return $this->hasManyThrough(Proof::class, CampaignStage::class);
    }

    public function extensionRequests(): HasMany
    {
        return $this->hasMany(ExtensionRequest::class);
    }

    /** The latest extension request (pending, approved or rejected). */
    public function extensionRequest(): HasOne
    {
        return $this->hasOne(ExtensionRequest::class)->latestOfMany();
    }

    public function edits(): HasMany
    {
        return $this->hasMany(CampaignEdit::class);
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(Document::class, 'documentable');
    }

    public function documentsOfType(DocumentType $type): MorphMany
    {
        return $this->documents()->where('type', $type->value);
    }

    public function isProject(): bool
    {
        return $this->type === CampaignType::Project;
    }

    public function isOwnedBy(User $user): bool
    {
        return $this->organization?->user_id === $user->id;
    }
}
