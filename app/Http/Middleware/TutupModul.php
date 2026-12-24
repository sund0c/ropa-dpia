<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class TutupModul
{
    /**
     * Modul ditutup: seluruh route-nya dialihkan ke beranda dan popup pengganti (dialog-{modul}) ditampilkan.
     * Kode modul sengaja dipertahankan. Untuk membukanya lagi, lepas middleware ini di routes/web.php
     * dan popup modul tersebut di beranda.
     */
    public function handle(Request $request, Closure $next, string $modul): Response
    {
        return redirect()->route('beranda')->with('modul_ditutup', $modul);
    }
}
