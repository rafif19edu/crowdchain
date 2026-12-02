<?php

namespace App\Services\Progress;

use App\Enums\DocumentType;
use App\Enums\DocumentVisibility;
use App\Models\Campaign;
use App\Models\ProgressUpdate;
use App\Models\User;
use App\Services\Files\DocumentStorage;
use App\Services\Trust\TrustScoreService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** FR-PP-01, Q79 */
class ProgressUpdateService
{
    public function __construct(private readonly DocumentStorage $storage, private readonly TrustScoreService $trust) {}

    /** @param  array<int, UploadedFile>  $images */
    public function post(Campaign $campaign, User $author, string $body, ?int $stageSequence, array $images): ProgressUpdate
    {
        $stageId = null;

        if ($stageSequence !== null) {
            $stageId = $campaign->stages()->where('sequence', $stageSequence)->value('id');

            if (! $stageId) {
                throw ValidationException::withMessages(['stage_sequence' => 'This campaign has no such stage.']);
            }
        }

        $update = DB::transaction(function () use ($campaign, $author, $body, $stageId, $images) {
            $update = $campaign->updates()->create([
                'body' => $body,
                'campaign_stage_id' => $stageId,
                'posted_by' => $author->id,
            ]);

            foreach ($images as $image) {
                $this->storage->store($image, $update, DocumentType::UpdateImage, DocumentVisibility::Public, $author);
            }

            return $update;
        });

        $this->trust->refresh($campaign);

        return $update->load(['documents', 'stage']);
    }
}
