import { api } from '../api/client'
import { PageHeader } from '../components/common'
import { useApiData } from '../hooks/useLiveData'

/**
 * Einmalige Einrichtung pro Handy: Die Kamera funktioniert im Browser nur über
 * https. Ist Home Assistant nur per http erreichbar, öffnet man die App über
 * die eigene HTTPS-Adresse des Add-ons und vertraut einmalig dem Haus-Zertifikat.
 */
export function SetupPage() {
  const { data } = useApiData(api.info, [])
  const secure = window.isSecureContext
  const port = data?.https_port
  const httpsUrl = port ? `https://${window.location.hostname}:${port}/` : null
  const certUrl = new URL('api/zertifikat', document.baseURI).toString()

  return (
    <main className="page page--form">
      <PageHeader title="Kamera einrichten" />

      {secure ? (
        <p className="setup-ok">Alles bereit: Auf dieser Seite darf die Kamera scannen.</p>
      ) : (
        <p className="note note--warn">
          Diese Seite ist gerade ohne Verschlüsselung geöffnet. Darum sperrt das Handy die Kamera. Die
          folgenden Schritte sind pro Handy nur einmal nötig.
        </p>
      )}

      {!httpsUrl && data && (
        <p className="note note--info">
          Die sichere Adresse ist im Add-on ausgeschaltet. Bitte in Home Assistant unter Add-on → Netzwerk den
          Port 8443 eintragen.
        </p>
      )}

      {httpsUrl && (
        <>
          <section className="setup-card">
            <h2>iPhone</h2>
            <ol className="setup-steps">
              <li>Diese Seite in <strong>Safari</strong> öffnen (nicht in der Home-Assistant-App).</li>
              <li>Zertifikat laden und „Zulassen“ tippen.</li>
              <li>
                Einstellungen → Allgemein → VPN und Geräteverwaltung → „Lebensmittelverwaltung Haus-CA“ →
                Installieren.
              </li>
              <li>
                Einstellungen → Allgemein → Info → Zertifikatsvertrauenseinstellungen → „Lebensmittelverwaltung
                Haus-CA“ einschalten.
              </li>
              <li>Sichere Adresse öffnen, dann Teilen → „Zum Home-Bildschirm“.</li>
            </ol>
          </section>

          <section className="setup-card">
            <h2>Android</h2>
            <ol className="setup-steps">
              <li>Diese Seite in <strong>Chrome</strong> öffnen.</li>
              <li>Zertifikat laden.</li>
              <li>
                Einstellungen → Sicherheit → Weitere Sicherheitseinstellungen → Verschlüsselung &amp; Anmeldedaten →
                Zertifikat installieren → CA-Zertifikat → die geladene Datei wählen.
              </li>
              <li>Sichere Adresse öffnen, dann Menü ⋮ → „Zum Startbildschirm hinzufügen“.</li>
            </ol>
            <p className="muted">Die Menünamen können je nach Hersteller leicht abweichen.</p>
          </section>

          <div className="setup-actions">
            {data?.certificate_available && (
              <a className="secondary-button" href={certUrl}>
                Zertifikat laden
              </a>
            )}
            <a className="primary-button" href={httpsUrl} target="_blank" rel="noopener">
              Sichere Adresse öffnen
            </a>
          </div>
          <p className="muted">Sichere Adresse: {httpsUrl}</p>
        </>
      )}
    </main>
  )
}
