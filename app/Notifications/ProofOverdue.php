<?php

namespace App\Notifications;

use App\Models\CampaignStage;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** FR-PP-06, FR-NT-02 */
class ProofOverdue extends Notification
{
    public function __construct(public readonly CampaignStage $stage) {}

    public function via(object $notifiable): array
    {
        return ['mail', 'database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("Proof overdue: {$this->stage->title}")
            ->greeting('Hello '.$notifiable->name.',')
            ->line("The proof of spending for {$this->stage->title} was due on {$this->stage->proof_due_at->format('j M Y')}.")
            ->line('The campaign now shows "Proof overdue" publicly and its Trust Score is reduced until the proof is approved.')
            ->action('Submit proof', url("/dashboard/campaigns/{$this->stage->campaign->ulid}"));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'proof_overdue',
            'campaign_id' => $this->stage->campaign->ulid,
            'stage' => $this->stage->sequence,
            'due_at' => $this->stage->proof_due_at?->toIso8601String(),
        ];
    }
}
