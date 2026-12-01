<?php

namespace App\Http\Requests\Campaign;

use Illuminate\Foundation\Http\FormRequest;

/** Every confirm endpoint takes the hash of a transaction signed in MetaMask. */
class TxHashRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'tx_hash' => ['required', 'string', 'regex:/^0x[0-9a-fA-F]{64}$/'],
            'is_anonymous' => ['sometimes', 'boolean'],
        ];
    }

    public function txHash(): string
    {
        return strtolower($this->validated('tx_hash'));
    }
}
