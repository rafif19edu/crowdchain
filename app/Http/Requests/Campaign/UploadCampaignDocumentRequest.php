<?php

namespace App\Http\Requests\Campaign;

use App\Enums\DocumentType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UploadCampaignDocumentRequest extends FormRequest
{
    public function rules(): array
    {
        $types = [DocumentType::CoverImage->value, DocumentType::GalleryImage->value, DocumentType::CampaignSupport->value];
        $isImage = in_array($this->input('type'), [DocumentType::CoverImage->value, DocumentType::GalleryImage->value], true);
        $max = 'max:'.config('crowdchain.uploads.max_kb');

        return [
            'type' => ['required', Rule::in($types)],
            'file' => $isImage
                ? ['required', 'image', 'mimes:jpg,jpeg,png', $max]
                : ['required', 'file', 'mimes:'.implode(',', config('crowdchain.uploads.mimes')), $max],
        ];
    }
}
