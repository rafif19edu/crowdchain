<?php

use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\CampaignController as AdminCampaignController;
use App\Http\Controllers\Api\V1\Admin\DashboardController;
use App\Http\Controllers\Api\V1\Admin\OrganizationController as AdminOrganizationController;
use App\Http\Controllers\Api\V1\Admin\ProofController as AdminProofController;
use App\Http\Controllers\Api\V1\Admin\ReleaseController;
use App\Http\Controllers\Api\V1\Admin\ReportController;
use App\Http\Controllers\Api\V1\Admin\UserController as AdminUserController;
use App\Http\Controllers\Api\V1\Auth\EmailVerificationController;
use App\Http\Controllers\Api\V1\Auth\PasswordResetController;
use App\Http\Controllers\Api\V1\Auth\RegisterController;
use App\Http\Controllers\Api\V1\Auth\SessionController;
use App\Http\Controllers\Api\V1\CampaignController;
use App\Http\Controllers\Api\V1\DocumentController;
use App\Http\Controllers\Api\V1\DonationController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\MetaController;
use App\Http\Controllers\Api\V1\My\CampaignController as MyCampaignController;
use App\Http\Controllers\Api\V1\My\ProgressController;
use App\Http\Controllers\Api\V1\My\ReleaseRequestController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\ProfileController;
use App\Http\Controllers\Api\V1\RateController;
use App\Http\Controllers\Api\V1\RecentProofController;
use App\Http\Controllers\Api\V1\RefundController;
use App\Http\Controllers\Api\V1\WalletController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| CrowdChain API v1  (docs/15-api-design.md)
|--------------------------------------------------------------------------
| Gates (docs/16 §2): auth:sanctum → not-suspended → verified → role → Policy.
*/

Route::prefix('v1')->name('api.v1.')->group(function () {
    Route::get('health', HealthController::class)->name('health');

    // --- Public -----------------------------------------------------------
    Route::get('organizations/{organization}', [OrganizationController::class, 'show'])->name('organizations.show');
    Route::get('documents/{document}/url', [DocumentController::class, 'url'])->name('documents.url');
    Route::get('campaigns', [CampaignController::class, 'index'])->name('campaigns.index');
    Route::get('campaigns/{campaign}', [CampaignController::class, 'show'])->name('campaigns.show');
    Route::get('campaigns/{campaign}/donations', [CampaignController::class, 'donations'])->name('campaigns.donations');
    Route::get('campaigns/{campaign}/timeline', [CampaignController::class, 'timeline'])->name('campaigns.timeline');
    Route::get('campaigns/{campaign}/updates', [CampaignController::class, 'updates'])->name('campaigns.updates');
    Route::get('campaigns/{campaign}/proofs', [CampaignController::class, 'proofs'])->name('campaigns.proofs');
    Route::get('proofs/recent', RecentProofController::class)->middleware('throttle:60,1')->name('proofs.recent');
    Route::get('rates/eth-myr', RateController::class)->middleware('throttle:60,1')->name('rates.eth-myr');
    Route::get('meta/options', MetaController::class)->name('meta.options');
    Route::get('auth/email/verify/{user}/{hash}', [EmailVerificationController::class, 'verify'])
        ->middleware(['signed', 'throttle:6,1'])->name('verification.verify');

    // --- Authentication ---------------------------------------------------
    Route::prefix('auth')->group(function () {
        Route::post('register', RegisterController::class)->middleware('throttle:10,1')->name('register');
        Route::post('login', [SessionController::class, 'store'])->name('login');
        Route::post('forgot-password', [PasswordResetController::class, 'sendLink'])->middleware('throttle:5,1')->name('password.email');
        Route::post('reset-password', [PasswordResetController::class, 'reset'])->middleware('throttle:5,1')->name('password.store');
    });

    // --- Logged in --------------------------------------------------------
    Route::middleware(['auth:sanctum', 'not-suspended'])->group(function () {
        Route::post('auth/logout', [SessionController::class, 'destroy'])->name('logout');
        Route::get('auth/me', [SessionController::class, 'show'])->name('me');
        Route::post('auth/email/verification-notification', [EmailVerificationController::class, 'resend'])
            ->middleware('throttle:6,1')->name('verification.send');

        Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
        Route::post('notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.read-all');
        Route::post('notifications/{id}/read', [NotificationController::class, 'read'])->name('notifications.read');

        Route::patch('profile', [ProfileController::class, 'update'])->name('profile.update');
        Route::put('profile/password', [ProfileController::class, 'updatePassword'])->name('profile.password');

        Route::middleware('verified-email')->group(function () {
            Route::post('wallet/nonce', [WalletController::class, 'nonce'])->middleware('throttle:10,1')->name('wallet.nonce');
            Route::post('wallet/link', [WalletController::class, 'link'])->middleware('throttle:10,1')->name('wallet.link');
            Route::delete('wallet', [WalletController::class, 'unlink'])->name('wallet.unlink');

            Route::middleware('role:fundraiser')->group(function () {
                Route::get('organization', [OrganizationController::class, 'mine'])->name('organization.mine');
                Route::post('organization', [OrganizationController::class, 'submit'])->name('organization.submit');
                Route::post('organization/renewal', [OrganizationController::class, 'renew'])->name('organization.renew');

                Route::prefix('my/campaigns')->name('my.campaigns.')->group(function () {
                    Route::get('/', [MyCampaignController::class, 'index'])->name('index');
                    Route::post('/', [MyCampaignController::class, 'store'])->name('store');
                    Route::get('{campaign}', [MyCampaignController::class, 'show'])->name('show');
                    Route::patch('{campaign}', [MyCampaignController::class, 'update'])->name('update');
                    Route::delete('{campaign}', [MyCampaignController::class, 'destroy'])->name('destroy');
                    Route::post('{campaign}/documents', [MyCampaignController::class, 'uploadDocument'])->name('documents');
                    Route::delete('{campaign}/documents/{document}', [MyCampaignController::class, 'deleteDocument'])->name('documents.destroy');
                    Route::post('{campaign}/submit', [MyCampaignController::class, 'submit'])->name('submit');
                    Route::post('{campaign}/extension', [MyCampaignController::class, 'requestExtension'])->name('extension');
                    Route::post('{campaign}/stages/{sequence}/proofs', [ProgressController::class, 'submitProof'])->whereNumber('sequence')->name('proofs.store');
                    Route::get('{campaign}/proofs', [ProgressController::class, 'proofs'])->name('proofs.index');
                    Route::post('{campaign}/updates', [ProgressController::class, 'postUpdate'])->name('updates.store');
                    Route::post('{campaign}/stages/{sequence}/release-request', ReleaseRequestController::class)->whereNumber('sequence')->name('release-request');
                });
            });

            Route::middleware('role:donor')->group(function () {
                Route::post('campaigns/{campaign}/donations/confirm', [DonationController::class, 'confirm'])
                    ->middleware('throttle:30,1')->name('donations.confirm');
                Route::get('my/donations', [DonationController::class, 'mine'])->name('my.donations');
                Route::get('my/donations/summary', [DonationController::class, 'summary'])->name('my.donations.summary');
                Route::get('my/donations/{donation}', [DonationController::class, 'receipt'])->name('my.donations.receipt');
                Route::get('my/refunds', [RefundController::class, 'index'])->name('my.refunds');
                Route::get('campaigns/{campaign}/refundable', [RefundController::class, 'onChain'])->name('refunds.refundable');
                Route::post('campaigns/{campaign}/refunds/confirm', [RefundController::class, 'confirm'])->middleware('throttle:30,1')->name('refunds.confirm');
            });
        });

        // --- Admin --------------------------------------------------------
        Route::middleware('role:admin')->prefix('admin')->name('admin.')->group(function () {
            Route::get('users', [AdminUserController::class, 'index'])->name('users.index');
            Route::get('users/{user}', [AdminUserController::class, 'show'])->name('users.show');
            Route::post('users/{user}/suspend', [AdminUserController::class, 'suspend'])->name('users.suspend');
            Route::post('users/{user}/unsuspend', [AdminUserController::class, 'unsuspend'])->name('users.unsuspend');

            Route::get('organizations', [AdminOrganizationController::class, 'index'])->name('organizations.index');
            Route::get('organizations/{organization}', [AdminOrganizationController::class, 'show'])->name('organizations.show');
            Route::post('organizations/{organization}/approve', [AdminOrganizationController::class, 'approve'])->name('organizations.approve');
            Route::post('organizations/{organization}/reject', [AdminOrganizationController::class, 'reject'])->name('organizations.reject');

            Route::get('audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');

            Route::get('campaigns', [AdminCampaignController::class, 'index'])->name('campaigns.index');
            Route::get('campaigns/{campaign}', [AdminCampaignController::class, 'show'])->name('campaigns.show');
            Route::post('campaigns/{campaign}/reject', [AdminCampaignController::class, 'reject'])->name('campaigns.reject');
            Route::get('campaigns/{campaign}/chain-params/create', [AdminCampaignController::class, 'creationParams'])->name('campaigns.create-params');
            Route::post('campaigns/{campaign}/confirm-create', [AdminCampaignController::class, 'confirmCreation'])->name('campaigns.confirm-create');
            Route::post('campaigns/{campaign}/extension/reject', [AdminCampaignController::class, 'rejectExtension'])->name('campaigns.extension.reject');
            Route::post('campaigns/{campaign}/extension/confirm', [AdminCampaignController::class, 'confirmExtension'])->name('campaigns.extension.confirm');
            Route::post('campaigns/{campaign}/restore', [AdminCampaignController::class, 'restore'])->name('campaigns.restore');

            Route::get('pending-actions', [DashboardController::class, 'pending'])->name('pending-actions');
            Route::get('dashboard', [DashboardController::class, 'stats'])->name('dashboard');
            Route::get('reports', [ReportController::class, 'show'])->name('reports');
            Route::get('campaigns/{campaign}/stages/{sequence}/chain-params', [ReleaseController::class, 'stageParams'])->whereNumber('sequence')->name('stages.params');
            Route::post('campaigns/{campaign}/stages/{sequence}/release/confirm', [ReleaseController::class, 'confirmRelease'])->whereNumber('sequence')->name('stages.release');
            Route::post('campaigns/{campaign}/stages/{sequence}/unfunded/confirm', [ReleaseController::class, 'confirmUnfunded'])->whereNumber('sequence')->name('stages.unfunded');
            Route::post('campaigns/{campaign}/finalize/confirm', [ReleaseController::class, 'confirmFinalize'])->name('campaigns.finalize');
            Route::post('campaigns/{campaign}/cancel/confirm', [ReleaseController::class, 'confirmCancel'])->name('campaigns.cancel');
            Route::post('contract/pause/confirm', [ReleaseController::class, 'confirmPause'])->name('contract.pause');
            Route::post('contract/unpause/confirm', [ReleaseController::class, 'confirmUnpause'])->name('contract.unpause');

            Route::get('proofs', [AdminProofController::class, 'index'])->name('proofs.index');
            Route::get('proofs/{proof}', [AdminProofController::class, 'show'])->name('proofs.show');
            Route::post('proofs/{proof}/reject', [AdminProofController::class, 'reject'])->name('proofs.reject');
            Route::get('proofs/{proof}/chain-params', [AdminProofController::class, 'params'])->name('proofs.params');
            Route::post('proofs/{proof}/confirm', [AdminProofController::class, 'confirm'])->name('proofs.confirm');
        });
    });
});
