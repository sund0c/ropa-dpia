<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title', 'RoPA & DPIA')</title>
    <style>
@include('layouts._app-css')
    </style>
</head>
<body>
    <div class="wadah">
        <div class="kepala-app"><a href="/" style="color:#cbd5e1;text-decoration:none">← Beranda</a> · <strong>Penyusunan RoPA &amp; DPIA</strong></div>

        <main class="kartu">
            @if (session('expired'))
                <div class="alert warn">Sesi sebelumnya sudah lebih dari 24 jam dan telah dihapus. Silakan mulai baru.</div>
            @endif
            @if (session('saved'))
                <div class="alert ok">{{ session('saved') }}</div>
            @endif

            @yield('content')
        </main>
    </div>

    <script>
@include('layouts._app-js')
</script>

</body>


</html>
