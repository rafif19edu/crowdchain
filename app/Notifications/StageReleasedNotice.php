<?php

namespace App\Notifications;

use App\Models\CampaignStage;
use App\Support\Wei;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Q83: the fundraiser gets email + in-app; donors get in-app only. */
class StageReleasedNotice extends Notification
{
    public function __construct(public readonly CampaignStage $stage, public readonly bool $toFundraiser) {}

    public function via(object $notifiable): array
    {
        return $this->toFundraiser ? ['mail', 'database'] : ['database'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $rm = Wei::rm((string) $this->stage->amount_myr);

        return (new MailMessage)
            ->subject("{$this->stage->title} released")
            ->greeting('Hello '.$notifiable->name.',')
            ->line("{$rm} for {$this->stage->title} was sent to your organisation wallet.")
            ->line('Upload the supplier invoice and bank transfer slip within 30 days.')
            ->action('Submit proof', url("/dashboard/campaigns/{$this->stage->campaign->ulid}"));
    }

    public function toArray(object $notifiable): array
    {
        return [
            'type' => 'stage_released',
            'campaign_id' => $this->stage->campaign->ulid,
            'campaign_title' => $this->stage->campaign->title,
            'stage' => $this->stage->sequence,
            'stage_title' => $this->stage->title,
            'amount_eth' => Wei::toEth((string) $this->stage->amount_wei),
            'amount_myr' => (string) $this->stage->amount_myr,
            'tx_hash' => $this->stage->release_tx_hash,
        ];
    }
}
