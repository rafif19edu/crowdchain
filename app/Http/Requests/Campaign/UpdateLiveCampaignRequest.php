<?php

namespace App\Http\Requests\Campaign;

use Illuminate\Foundation\Http\FormRequest;

/** After approval only text can change (FR-CC-09, D-23). */
class UpdateLiveCampaignRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'required', 'string', 'min:10', 'max:150'],
            'description' => ['sometimes', 'required', 'string', 'min:50', 'max:10000'],
        ];
    }
}
