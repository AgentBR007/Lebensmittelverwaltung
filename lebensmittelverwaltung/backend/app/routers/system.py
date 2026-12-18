from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import __version__
from ..deps import get_app_settings, get_session
from ..schemas import HealthOut, RevisionOut
from ..services.revision import get_revision

router = APIRouter(tags=["System"])


@router.get("/health", response_model=HealthOut)
def health(session: Session = Depends(get_session)):
    session.execute(text("SELECT 1"))
    return HealthOut(status="ok", version=__version__, database="ok")


@router.get("/revision", response_model=RevisionOut)
def revision(session: Session = Depends(get_session)):
    """Leichtgewichtiger Endpunkt für den Geräte-Sync (Polling)."""
    return RevisionOut(revision=get_revision(session))


@router.get("/info")
def info(request: Request):
    """Infos für die Einrichtungsseite: gibt es eine HTTPS-Adresse und ein Zertifikat?"""
    settings = get_app_settings(request)
    cert = settings.ca_cert_file
    return {
        "version": __version__,
        "https_port": settings.https_port,
        "certificate_available": bool(cert and cert.is_file()),
        "expiry_warning_days": settings.expiry_warning_days,
        "home_assistant": settings.ha_publish and bool(settings.ha_token),
    }


@router.get("/zertifikat", include_in_schema=False)
def certificate(request: Request):
    """Liefert das Haus-Zertifikat (öffentlicher Teil), damit Handys der
    lokalen HTTPS-Adresse vertrauen können."""
    cert = get_app_settings(request).ca_cert_file
    if not cert or not cert.is_file():
        return JSONResponse(status_code=404, content={"detail": "Kein Zertifikat vorhanden"})
    return FileResponse(
        cert,
        media_type="application/x-x509-ca-cert",
        filename="Vorrat-Zertifikat.crt",
        # inline: iPhone bietet dann direkt "Profil installieren" an
        content_disposition_type="inline",
    )


@router.get("/ha/sensors")
def ha_sensors(request: Request, session: Session = Depends(get_session)):
    """Vorschau: genau das, was an Home Assistant gemeldet wird."""
    from ..services.ha_sensors import compute_sensors

    return compute_sensors(session, warning_days=get_app_settings(request).expiry_warning_days)
