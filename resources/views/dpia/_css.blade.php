{{-- Gaya PDF DPIA (dipakai juga oleh versi offline). Aturan @page dan header TERBATAS ada di dpia/pdf. --}}
        body {
            font-family: Helvetica, Arial, sans-serif;
            font-size: 9.5pt;
            color: #000;
            line-height: 1.35;
        }

        .sampul {
            text-align: center;
            margin: 30pt 0 22pt;
        }

        .sampul .judul {
            font-size: 14pt;
            font-weight: bold;
            letter-spacing: .3pt;
        }

        .sampul .instansi {
            font-size: 12pt;
            font-weight: bold;
            margin-top: 6pt;
        }

        .sampul .tahun {
            font-size: 11pt;
            font-weight: bold;
            margin-top: 4pt;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        .kv td,
        .grid th,
        .grid td {
            border: 0.75pt solid #000;
            padding: 4pt 5pt;
            vertical-align: top;
            text-align: left;
        }

        .kv td.k {
            width: 34%;
            font-weight: bold;
        }

        .grid th {
            background: #f2f2f2;
            font-weight: bold;
        }

        .grid.kecil th,
        .grid.kecil td {
            font-size: 7.5pt;
            padding: 3pt 4pt;
        }

        .c {
            text-align: center !important;
        }

        .muted {
            color: #555;
            font-style: italic;
        }

        h2 {
            font-size: 10.5pt;
            background: #e5e5e5;
            border: 0.75pt solid #000;
            padding: 4pt 6pt;
            margin: 0 0 8pt;
        }

        h2.halaman-baru {
            page-break-before: always;
        }

        h3.halaman-baru {
            page-break-before: always;
            margin-top: 0;
        }

        h3 {
            font-size: 9.5pt;
            margin: 10pt 0 4pt;
        }

        ol,
        ul {
            margin: 0;
            padding-left: 14pt;
        }

        li {
            margin-bottom: 2pt;
        }

        .kotak {
            font-family: "DejaVu Sans", sans-serif;
            font-size: 10pt;
        }

        .pilihan div {
            margin-bottom: 4pt;
        }

        .matriks th,
        .matriks td {
            border: 0.75pt solid #000;
            padding: 4pt;
            text-align: center;
            font-size: 8pt;
        }

        .matriks td {
            font-weight: bold;
            width: 44pt;
            height: 20pt;
        }

        .catatan {
            border: 0.75pt solid #000;
            padding: 6pt;
            min-height: 30pt;
        }

        .blok-ttd {
            margin-top: 26pt;
            page-break-inside: avoid;
        }

        .blok-ttd .tempat {
            text-align: center;
            margin-bottom: 18pt;
        }

        .ttd td {
            border: 0;
            text-align: center;
            vertical-align: top;
            width: 33.33%;
            padding: 0 6pt;
        }

        .ttd .ruang {
            height: 65pt;
        }

        .ttd .nama {
            font-weight: bold;
            text-decoration: underline;
        }

        .ttd .kosong {
            font-weight: normal;
            text-decoration: none;
        }

        .ttd .ruang {
            vertical-align: middle;
        }

        .ttd .tte {
            font-size: 8pt;
            font-style: italic;
            color: #333;
        }

        .ttd .ruang-ttd {
            height: 60pt;
        }

