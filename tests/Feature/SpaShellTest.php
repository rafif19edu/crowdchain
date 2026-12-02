<?php

/*
| The React SPA (Q85): every non-API path returns the Blade shell, while API
| paths keep their JSON answers (including JSON 404s).
*/

beforeEach(fn () => $this->withoutVite());

it('serves the SPA shell for front-end routes', function (string $path) {
    $this->get($path)
        ->assertOk()
        ->assertSee('<div id="root"></div>', escape: false);
})->with(['/', '/campaigns', '/campaigns/01JABC/some-slug', '/dashboard/campaigns/new', '/admin/pending', '/no-such-page']);

it('keeps unknown API paths as JSON 404s', function () {
    $this->getJson('/api/v1/no-such-endpoint')
        ->assertNotFound()
        ->assertJsonStructure(['message']);

    $this->get('/api/unknown')->assertNotFound();
});

it('does not hijack the health and Sanctum routes', function () {
    $this->getJson('/api/v1/health')->assertOk()->assertJsonPath('data.status', 'ok');
    $this->get('/sanctum/csrf-cookie')->assertNoContent();
});
