<?php

namespace App\Http\Requests\Campaign;

use App\Enums\CampaignCategory;
use App\Enums\CampaignType;
use Brick\Math\BigDecimal;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * Create or fully edit a draft (FR-CC-01 to FR-CC-03). Limits come from
 * config/crowdchain.php (D-20, D-21, D-22).
 */
class SaveCampaignRequest extends FormRequest
{
    public function rules(): array
    {
        $l = config('crowdchain.limits');
        $isProject = $this->input('type') === CampaignType::Project->value;
        $money = ['numeric', 'decimal:0,2'];

        $rules = [
            'type' => ['required', Rule::enum(CampaignType::class)],
            'title' => ['required', 'string', 'min:10', 'max:150'],
            'description' => ['required', 'string', 'min:50', 'max:10000'],
            'category' => ['required', Rule::enum(CampaignCategory::class)],
        ];

        if ($isProject) {
            return $rules + [
                'goal_myr' => ['required', ...$money, 'min:'.$l['project_goal_myr']['min'], 'max:'.$l['project_goal_myr']['max']],
                'duration_days' => ['required', 'integer', 'min:'.$l['project_duration_days']['min'], 'max:'.$l['project_duration_days']['max']],
                'stages' => ['required', 'array', 'min:'.$l['project_stages']['min'], 'max:'.$l['project_stages']['max']],
                'stages.*.title' => ['required', 'string', 'max:150'],
                'stages.*.description' => ['nullable', 'string', 'max:2000'],
                'stages.*.amount_myr' => ['required', ...$money, 'gt:0'],
                'stages.*.expected_date' => ['required', 'date'],
            ];
        }

        return $rules + [
            'weekly_amount_myr' => ['required', ...$money, 'min:'.$l['weekly_amount_myr']['min'], 'max:'.$l['weekly_amount_myr']['max']],
            'weeks_count' => ['required', 'integer', 'min:'.$l['weekly_weeks']['min'], 'max:'.$l['weekly_weeks']['max']],
            'start_date' => ['required', 'date', 'after:today'],
            'items' => ['required', 'array', 'min:1', 'max:30'],
            'items.*.name' => ['required', 'string', 'max:100'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'max:99999'],
            'items.*.unit' => ['required', 'string', 'max:20'],
            'items.*.est_price_myr' => ['required', ...$money, 'gt:0'],
        ];
    }

    /** Cross-field rules: sums must match exactly, dates must be in order. */
    public function after(): array
    {
        return [function (Validator $validator) {
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $sum = fn (array $rows, string $key) => array_reduce(
                $rows, fn (BigDecimal $total, array $row) => $total->plus((string) $row[$key]), BigDecimal::zero(),
            );

            if ($this->input('type') === CampaignType::Project->value) {
                $total = $sum($this->input('stages'), 'amount_myr');
                if (! $total->isEqualTo((string) $this->input('goal_myr'))) {
                    $validator->errors()->add('stages', "Milestones add up to RM {$total->toScale(2)} but the goal is RM {$this->input('goal_myr')}.");
                }

                $earliest = today()->addDays((int) $this->input('duration_days'));
                $previous = null;
                foreach ($this->input('stages') as $i => $stage) {
                    $date = Carbon::parse($stage['expected_date']);
                    if ($date->lte($earliest)) {
                        $validator->errors()->add("stages.{$i}.expected_date", 'Milestone dates must be after the fundraising deadline.');
                    }
                    if ($previous && $date->lte($previous)) {
                        $validator->errors()->add("stages.{$i}.expected_date", 'Milestone dates must be in order.');
                    }
                    $previous = $date;
                }

                return;
            }

            $total = $sum($this->input('items'), 'est_price_myr');
            if (! $total->isEqualTo((string) $this->input('weekly_amount_myr'))) {
                $validator->errors()->add('items', "Items add up to RM {$total->toScale(2)} but the weekly amount is RM {$this->input('weekly_amount_myr')}.");
            }
        }];
    }
}
