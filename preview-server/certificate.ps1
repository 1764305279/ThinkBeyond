# PowerShell 7. No machine trust-store or certificate-store changes.
param([Parameter(Mandatory)][string]$Directory)
$ErrorActionPreference = 'Stop'
$rsa = [System.Security.Cryptography.RSA]::Create(2048)
$request = [System.Security.Cryptography.X509Certificates.CertificateRequest]::new(
    'CN=localhost', $rsa, [System.Security.Cryptography.HashAlgorithmName]::SHA256,
    [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
$names = [System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
$names.AddDnsName('localhost')
$names.AddIpAddress([System.Net.IPAddress]::Loopback)
$request.CertificateExtensions.Add($names.Build())
$now = [DateTimeOffset]::UtcNow
$cert = $request.CreateSelfSigned($now.AddMinutes(-5), $now.AddDays(30))
[IO.File]::WriteAllText((Join-Path $Directory 'tls.key'), $rsa.ExportPkcs8PrivateKeyPem())
[IO.File]::WriteAllText((Join-Path $Directory 'tls.pem'), $cert.ExportCertificatePem())
$cert.Dispose()
$rsa.Dispose()
