<?php

use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| React SPA (Q85, docs/17 §1)
|--------------------------------------------------------------------------
| Every path that is not the API, Sanctum, storage or the health check returns
| the single Blade shell; React Router decides what to show.
*/

Route::view('/{any?}', 'app')
    ->where('any', '^(?!api(/|$)|sanctum(/|$)|storage(/|$)|up$).*$')
    ->name('spa');
