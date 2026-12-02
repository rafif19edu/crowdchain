<?php

namespace App\Http\Requests\Progress;

use Illuminate\Foundation\Http\FormRequest;

/** FR-PP-02, Q76 (personal data must be covered before upload), Q78. */
class SubmitProofRequest extends FormRequest
{
    public function rules(): array
    {
        $file = ['file', 'mimes:'.implode(',', config('crowdchain.uploads.mimes')), 'max:'.config('crowdchain.uploads.max_kb')];

        return [
            'amount_spent_myr' => ['required', 'numeric', 'decimal:0,2', 'gt:0', 'max:1000000'],
            'description' => ['required', 'string', 'min:10', 'max:2000'],
            'invoice' => ['required', ...$file],
            'transfer_slip' => ['required', ...$file],
            'exchange_statement' => ['nullable', ...$file],
            'personal_data_covered' => ['accepted'],
        ];
    }

    public function messages(): array
    {
        return ['personal_data_covered.accepted' => 'Confirm that full account numbers, IC numbers and other personal data are covered. These files become public.'];
    }
}
