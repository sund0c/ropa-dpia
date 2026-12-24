@props(['modul', 'judul'])
<dialog id="dialog-{{ $modul }}" class="dialog" aria-labelledby="judul-{{ $modul }}" @if (session('modul_ditutup') === $modul) open @endif>
    <h2 id="judul-{{ $modul }}">{{ $judul }}</h2>
    <p>{{ $slot }}</p>
    <form method="dialog"><button type="submit">Tutup</button></form>
</dialog>
