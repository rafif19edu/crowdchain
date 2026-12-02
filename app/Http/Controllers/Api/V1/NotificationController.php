<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** FR-NT-01: the bell. Loaded on page navigation, no websockets (D-49). */
class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $page = $request->user()->notifications()->paginate(20);

        return ApiResponse::success(
            collect($page->items())->map(fn ($n) => ['id' => $n->id, 'data' => $n->data, 'read_at' => $n->read_at?->toIso8601String(), 'created_at' => $n->created_at->toIso8601String()]),
            meta: ['current_page' => $page->currentPage(), 'total' => $page->total(), 'last_page' => $page->lastPage(), 'unread_count' => $request->user()->unreadNotifications()->count()],
        );
    }

    public function read(Request $request, string $id): JsonResponse
    {
        $request->user()->notifications()->findOrFail($id)->markAsRead();

        return ApiResponse::success(null, 'Marked as read.');
    }

    public function readAll(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications->markAsRead();

        return ApiResponse::success(null, 'All marked as read.');
    }
}
