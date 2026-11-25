$ErrorActionPreference = "Stop"
$base = "D:\工作\AI旅游规划项目"
$docxDir = Join-Path $base "交付-DOCX"
$pdfDir  = Join-Path $base "交付-PDF"
New-Item -ItemType Directory -Force -Path $pdfDir | Out-Null

$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
    Get-ChildItem -Path $docxDir -Filter *.docx | ForEach-Object {
        $src = $_.FullName
        $dst = Join-Path $pdfDir ($_.BaseName + ".pdf")
        $doc = $word.Documents.Open($src, $false, $true)
        try {
            $doc.ExportAsFixedFormat($dst, 17)
        } finally {
            $doc.Close($false)
        }
        "{0} -> {1:0.0} MB" -f $_.BaseName, ((Get-Item $dst).Length / 1MB)
    }
} finally {
    $word.Quit()
    [System.Runtime.Interopservices.Marshal]::ReleaseComObject($word) | Out-Null
}