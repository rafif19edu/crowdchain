<?php

namespace App\Notifications;

use App\Models\Campaign;
use Illuminate\Notifications\Notification;

/** Q83: in-app notice to the fundraiser and donors. */
class CampaignCompletedNotice extends Notification
{
    public function __construct(public readonly Campaign $campaign) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'campaign_completed',
            'campaign_id' => $this->campaign->ulid,
            'campaign_title' => $this->campaign->title,
        ];
    }
}
