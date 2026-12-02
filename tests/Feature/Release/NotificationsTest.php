<?php

use App\Models\Campaign;
use App\Notifications\CampaignCompletedNotice;

it('lists notifications with an unread count and marks them read', function () {
    $user = donor();
    $campaign = Campaign::factory()->live()->create();
    $user->notify(new CampaignCompletedNotice($campaign));
    $user->notify(new CampaignCompletedNotice($campaign));

    $response = $this->actingAs($user)->getJson('/api/v1/notifications')
        ->assertOk()->assertJsonPath('meta.unread_count', 2)->assertJsonPath('data.0.data.type', 'campaign_completed');

    $this->actingAs($user)->postJson('/api/v1/notifications/'.$response->json('data.0.id').'/read')->assertOk();
    $this->actingAs($user)->getJson('/api/v1/notifications')->assertJsonPath('meta.unread_count', 1);

    $this->actingAs($user)->postJson('/api/v1/notifications/read-all')->assertOk();
    $this->actingAs($user)->getJson('/api/v1/notifications')->assertJsonPath('meta.unread_count', 0);
});

it("cannot read someone else's notification", function () {
    $owner = donor();
    $owner->notify(new CampaignCompletedNotice(Campaign::factory()->live()->create()));

    $this->actingAs(donor())->postJson('/api/v1/notifications/'.$owner->notifications()->first()->id.'/read')->assertNotFound();
});
