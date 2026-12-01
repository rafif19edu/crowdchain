<?php

namespace App\Notifications;

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** FR-NT-02: campaign decision (email + in-app). */
class CampaignReviewed extends Notification
{
    public function __construct(public readonly Campaign $campaign) {}

    public function via(object $notifiable): array
    {
        return ['mail', 'database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $approved = $this->campaign->status !== CampaignStatus::Rejected;
        $mail = (new MailMessage)->greeting('Hello '.$notifiable->name.',');

        return $approved
            ? $mail->subject('Your campaign is live')
                ->line("“{$this->campaign->title}” was approved and created on the blockchain. It now accepts donations.")
                ->action('View campaign', url("/campaigns/{$this->campaign->ulid}"))
            : $mail->subject('Your campaign needs changes')
                ->line("“{$this->campaign->title}” was not approved.")
                ->line('Reason: '.$this->campaign->rejection_reason)
                ->action('Edit and resubmit', url("/dashboard/campaigns/{$this->campaign->ulid}"));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'campaign_reviewed',
            'campaign_id' => $this->campaign->ulid,
            'status' => $this->campaign->status->value,
            'reason' => $this->campaign->rejection_reason,
        ];
    }
}
