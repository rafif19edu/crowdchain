<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Services\Reports\PlatformReport;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

/** FR-RP-01 — read-only report for a period (D-128). */
class ReportController extends Controller
{
    private const MAX_MONTHS = 24;

    /** GET /admin/reports?from=&to= (default: the last six months, this month included) */
    public function show(Request $request, PlatformReport $report): JsonResponse
    {
        $input = $request->validate([
            'from' => ['nullable', 'required_with:to', 'date_format:Y-m-d'],
            'to' => ['nullable', 'required_with:from', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        $tz = config('crowdchain.timezone');
        $to = Carbon::parse($input['to'] ?? now($tz)->toDateString(), $tz);
        $from = isset($input['from']) ? Carbon::parse($input['from'], $tz) : $to->copy()->startOfMonth()->subMonths(5);

        if ($from->copy()->addMonthsNoOverflow(self::MAX_MONTHS)->lte($to)) {
            throw ValidationException::withMessages(['to' => 'A report covers at most '.self::MAX_MONTHS.' months.']);
        }

        return ApiResponse::success($report->build($from, $to));
    }
}
