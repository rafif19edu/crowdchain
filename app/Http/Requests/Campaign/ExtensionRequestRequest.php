<?php

namespace App\Http\Requests\Campaign;

use Illuminate\Foundation\Http\FormRequest;

/** POST /my/campaigns/{id}/extension: a reason and how many days to add (D-121). */
class ExtensionRequestRequest extends FormRequest
{
    public const MAX_DAYS = 365;

    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'min:10', 'max:2000'],
            'days' => ['required', 'integer', 'min:1', 'max:'.self::MAX_DAYS],
        ];
    }
}
