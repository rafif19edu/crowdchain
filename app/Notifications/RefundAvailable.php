<?php

namespace App\Notifications;

use App\Models\Campaign;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** FR-NT-02, Q83: donors are told they can claim part of their donation back. */
class RefundAvailable extends Notification
{
    public function __construct(public readonly Campaign $campaign, public readonly string $reason) {}

    public function via(object $notifiable): array
    {
        return ['mail', 'database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('A refund is available: '.$this->campaign->title)
            ->greeting('Hello '.$notifiable->name.',')
            ->line($this->reason)
            ->line('Your share is held by the CrowdChain contract. Claim it from your donation history with MetaMask.')
            ->action('Claim refund', url('/dashboard/donations'));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'refund_available',
            'campaign_id' => $this->campaign->ulid,
            'campaign_title' => $this->campaign->title,
            'reason' => $this->reason,
        ];
    }
}
