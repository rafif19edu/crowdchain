<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="CrowdChain — blockchain-based trusted crowdfunding for registered welfare organisations.">
    <meta name="theme-color" content="#0F0A1F">
    <script>
        // Apply the saved theme before the first paint (lib/theme.ts). Dark is the default.
        try {
            if (localStorage.getItem('cc-theme') === 'light') {
                document.documentElement.classList.add('light');
                document.querySelector('meta[name="theme-color"]').setAttribute('content', '#F8F5FC');
            } else {
                document.documentElement.classList.add('dark');
            }
        } catch (e) {
            document.documentElement.classList.add('dark');
        }
    </script>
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
