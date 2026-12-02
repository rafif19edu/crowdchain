<?php

namespace App\Http\Requests\Campaign;

use App\Enums\CancelCategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Q82 */
class CancelCampaignRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'tx_hash' => ['required', 'string', 'regex:/^0x[0-9a-fA-F]{64}$/'],
            'category' => ['required', Rule::enum(CancelCategory::class)],
            'reason' => ['required', 'string', 'min:10', 'max:2000'],
        ];
    }
}
