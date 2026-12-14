# Workflows de GitHub Actions (pendientes de activar)

El token usado durante el desarrollo no tenía permiso `workflow`, así que estos dos ficheros no se
han podido subir a `.github/workflows/`. Para activarlos, con una cuenta que tenga acceso de escritura:

```bash
mkdir -p .github/workflows
git mv docs/github-workflows/ci.yml docs/github-workflows/backup.yml .github/workflows/
git commit -m "Activar CI y copia de seguridad" && git push
```

También se pueden crear desde la web de GitHub (Add file → Create new file) pegando su contenido.

- `ci.yml`: lint, tipos, tests con cobertura, build y E2E en cada push y PR.
- `backup.yml`: copia nocturna cifrada de la BD (ver [../copias-de-seguridad.md](../copias-de-seguridad.md)).
