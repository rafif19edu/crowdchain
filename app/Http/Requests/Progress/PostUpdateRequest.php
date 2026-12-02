<?php

namespace App\Http\Requests\Progress;

use Illuminate\Foundation\Http\FormRequest;

/** FR-PP-01, Q79: plain text, up to 5 images. */
class PostUpdateRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'body' => ['required', 'string', 'min:10', 'max:5000'],
            'stage_sequence' => ['nullable', 'integer', 'min:0'],
            'images' => ['nullable', 'array', 'max:5'],
            'images.*' => ['image', 'mimes:jpg,jpeg,png', 'max:'.config('crowdchain.uploads.max_kb')],
        ];
    }
}
