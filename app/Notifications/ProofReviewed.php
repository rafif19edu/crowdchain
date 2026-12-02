<?php

namespace App\Notifications;

use App\Enums\ProofStatus;
use App\Models\Proof;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ProofReviewed extends Notification
{
    public function __construct(public readonly Proof $proof) {}

    public function via(object $notifiable): array
    {
        return ['mail', 'database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $stage = $this->proof->stage;
        $approved = $this->proof->status === ProofStatus::Approved;

        return (new MailMessage)
            ->subject($approved ? "Proof approved: {$stage->title}" : "Proof needs changes: {$stage->title}")
            ->greeting('Hello '.$notifiable->name.',')
            ->line($approved
                ? 'Your proof of spending was approved and its hash is recorded on the blockchain. You can now request the next stage.'
                : 'Your proof of spending was not approved. Reason: '.$this->proof->rejection_reason)
            ->action('Open campaign', url("/dashboard/campaigns/{$stage->campaign->ulid}"));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'proof_reviewed',
            'proof_id' => $this->proof->ulid,
            'campaign_id' => $this->proof->stage->campaign->ulid,
            'stage' => $this->proof->stage->sequence,
            'status' => $this->proof->status->value,
            'reason' => $this->proof->rejection_reason,
        ];
    }
}
