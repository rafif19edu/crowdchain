<?php

namespace Database\Factories;

use App\Enums\CampaignCategory;
use App\Enums\CampaignStatus;
use App\Enums\CampaignType;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\User;
use App\Support\Wei;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * Project campaign with 3 milestones (RM 3,000 / 4,000 / 3,000) by default.
 *
 * @extends Factory<Campaign>
 */
class CampaignFactory extends Factory
{
    public function definition(): array
    {
        return [
            'organization_id' => fn () => Organization::factory()->verified()->create([
                'user_id' => User::factory()->fundraiser()->withWallet(),
            ])->id,
            'type' => CampaignType::Project,
            'title' => 'Repair the leaking roof of the hostel',
            'description' => str_repeat('The girls’ hostel roof leaks every monsoon season. ', 3),
            'category' => CampaignCategory::FacilitiesMaintenance,
            'goal_myr' => '10000.00',
            'duration_days' => 30,
        ];
    }

    public function configure(): static
    {
        return $this->afterCreating(function (Campaign $campaign) {
            if ($campaign->stages()->exists()) {
                return;
            }

            if ($campaign->type === CampaignType::Weekly) {
                for ($i = 0; $i < $campaign->weeks_count; $i++) {
                    $date = $campaign->start_date->copy()->addWeeks($i);
                    $campaign->stages()->create([
                        'sequence' => $i, 'title' => 'Week '.($i + 1), 'amount_myr' => $campaign->weekly_amount_myr,
                        'due_date' => $date->toDateString(), 'release_at' => $date->copy()->startOfDay()->subHours(8),
                    ]);
                }

                return;
            }

            foreach ([['Remove old roof', '3000'], ['New roof', '4000'], ['Ceiling and paint', '3000']] as $i => [$title, $myr]) {
                $campaign->stages()->create([
                    'sequence' => $i, 'title' => $title, 'amount_myr' => $myr,
                    'due_date' => now()->addDays(40 + 20 * $i)->toDateString(),
                ]);
            }
        });
    }

    public function weekly(int $weeks = 4, string $amount = '1080.00'): static
    {
        return $this->state(fn () => [
            'type' => CampaignType::Weekly,
            'title' => 'Weekly food fund for 60 tahfiz students',
            'category' => CampaignCategory::FoodDailyNeeds,
            'weekly_amount_myr' => $amount,
            'weeks_count' => $weeks,
            'release_weekday' => 1,
            'start_date' => now()->next('Monday')->toDateString(),
            'goal_myr' => number_format((float) $amount * $weeks, 2, '.', ''),
            'duration_days' => null,
        ]);
    }

    public function status(CampaignStatus $status): static
    {
        return $this->afterMaking(fn (Campaign $c) => $c->status = $status);
    }

    /** Created on-chain at RM 10,000 per ETH. */
    public function live(CampaignStatus $status = CampaignStatus::Active): static
    {
        return $this->afterMaking(function (Campaign $c) use ($status) {
            $c->status = $status;
            $c->rate_myr_per_eth = '10000.00';
            $c->goal_wei = Wei::fromMyr((string) $c->goal_myr, '10000');
            $c->deadline_at = now()->addDays(30);
            $c->approved_at = now();
            $c->submitted_at = now()->subDay();
            $c->docs_hash = '0x'.str_repeat('ab', 32);
        })->afterCreating(function (Campaign $c) {
            $c->stages->each(fn ($s) => $s->forceFill(['amount_wei' => Wei::fromMyr((string) $s->amount_myr, '10000')])->save());
        });
    }
}
