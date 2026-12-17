<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="CrowdChain — blockchain-based trusted crowdfunding for registered welfare organisations.">
    <meta name="theme-color" content="#0F0A1F">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="alternate icon" href="/favicon.ico">
    <title>{{ config('app.name', 'CrowdChain') }}</title>
    @viteReactRefresh
    @vite('resources/frontend/main.tsx')
</head>
<body>
    <div id="root"></div>
    <noscript>CrowdChain needs JavaScript to run.</noscript>
</body>
</html>
