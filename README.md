# Digital Library Information Retrieval System

Proyek Ujian Akhir Semester (UAS) mata kuliah **Temu Kembali Informasi** — Program Studi S1 Informatika, Fakultas Ilmu Komputer, Universitas Pembangunan Nasional "Veteran" Jakarta.

**Judul Proyek:**  
*Digital Library Information Retrieval System: Implementasi dan Evaluasi Boolean Retrieval, Vector Space Model (TF-IDF + Cosine Similarity), dan BM25 pada Koleksi Buku Digital Goodreads 10K*

## Struktur Direktori

```text
.
├── notebooks/
│   └── digital_library_ir_system.ipynb
├── src/
├── .gitignore
├── requirements.txt
└── README.md
```

## Sumber Dataset

- **Dataset:** [Best Books (10k) Multi-Genre Data](https://www.kaggle.com/datasets/ishikajohari/best-books-10k-multi-genre-data) (`ishikajohari/best-books-10k-multi-genre-data`)
- **Cara Memuat:** Menggunakan `kagglehub.load_dataset(KaggleDatasetAdapter.PANDAS, ...)`

## Instalasi & Cara Menjalankan

### Aplikasi Web (FastAPI + Next.js)
Demo: https://digital-library-frontend-beta.vercel.app/

```bash
# 1. Setup backend Python
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r src/backend/requirements.txt

# 2. Setup frontend Node.js
npm --prefix src/frontend install

# 3. Jalankan backend (:8000) dan frontend (:3000) sekaligus
./scripts/dev.sh
```

Atau jalankan terpisah di dua terminal:

```bash
uvicorn main:app --app-dir src/backend --reload --port 8000
npm --prefix src/frontend run dev
```

Buka `http://localhost:3000` di browser.

### Notebook Eksperimen

```bash
pip install -r requirements.txt
```

Jalankan notebook `notebooks/digital_library_ir_system.ipynb` menggunakan kernel `.venv`.

## Contoh Query Pengujian

| ID | Query Natural (VSM / BM25) | Query Boolean |
|---|---|---|
| Q01 | `dystopian totalitarian society surveillance` | `(dystopian OR totalitarian) AND surveillance` |
| Q02 | `wizard magic school fantasy` | `(wizard OR magic) AND school AND fantasy` |
| Q03 | `world war ii holocaust survival` | `(holocaust OR nazi) AND survival AND NOT fiction` |
| Q04 | `personal finance wealth investing habits` | `(finance OR wealth OR investing) AND money` |
| Q05 | `detective murder mystery london` | `detective AND murder AND (london OR mystery)` |
