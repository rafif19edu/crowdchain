<?php

use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Notifications\ProofOverdue;
use Illuminate\Support\Facades\Notification;

it('flags a campaign once when a released stage has no proof after 30 days', function () {
    Notification::fake();
    $campaign = Campaign::factory()->live()->create();
    $campaign->stages()->where('sequence', 0)->update([
        'status' => StageStatus::Released->value, 'released_at' => now()->subDays(31), 'proof_due_at' => now()->subDay(),
    ]);

    $this->artisan('proofs:check-overdue')->assertSuccessful();
    $this->artisan('proofs:check-overdue')->assertSuccessful();

    expect($campaign->fresh()->proof_overdue)->toBeTrue();
    Notification::assertSentToTimes($campaign->organization->user, ProofOverdue::class, 1);
});

it('does not flag stages still within 30 days', function () {
    $campaign = Campaign::factory()->live()->create();
    $campaign->stages()->where('sequence', 0)->update([
        'status' => StageStatus::Released->value, 'released_at' => now()->subDays(5), 'proof_due_at' => now()->addDays(25),
    ]);

    $this->artisan('proofs:check-overdue');

    expect($campaign->fresh()->proof_overdue)->toBeFalse();
});
