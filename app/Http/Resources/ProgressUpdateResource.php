<?php

namespace App\Http\Resources;

use App\Models\ProgressUpdate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ProgressUpdate */
class ProgressUpdateResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'body' => $this->body, // plain text; the frontend renders it as text, never HTML (NFR-SEC-12)
            'stage' => $this->stage ? ['sequence' => $this->stage->sequence, 'title' => $this->stage->title] : null,
            'images' => DocumentResource::collection($this->documents),
            'posted_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
