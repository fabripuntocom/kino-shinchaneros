# Plugin de ShinChaneros para Kino TV

Plugin no oficial para integrar el catálogo de [shinchaneros.tv](https://shinchaneros.tv/) (episodios y películas de **Shin Chan** y **Doraemon**) en **Kino TV** para Android / Android TV.

## Qué incluye

- **Inicio (`home`)**: filas de Series (Shin Chan y Doraemon), Películas de Shin Chan, Películas de Doraemon y Temporadas de Shin Chan.
- **Explorar (`browse`)**: paginación completa ("Ver más") para películas y temporadas.
- **Búsqueda (`search`)**: búsqueda por título y año en series y películas.
- **Episodios (`episodes`)**: selector nativo de temporadas (27 temporadas de Shin Chan y temporadas 1979–2005 de Doraemon) con miniaturas y títulos completos.
- **Reproducción (`resolve`) y descargas (`download`)**: resolución en el momento de los enlaces `.mp4` firmados de `play.shinchaneros.tv` y subtítulos `.vtt` multiidioma.

## Cómo instalarlo en Kino TV

### Opción 1: Desde un repositorio público de GitHub (recomendada)

1. Creá un repositorio público en GitHub (por ejemplo `kino-plugin-shinchaneros`).
2. Actualizá el campo `"author"` en `kino-plugin.json` con tu usuario de GitHub.
3. Subí `kino-plugin.json`, `plugin.js` y `README.md` a la raíz de la rama principal (`main`).
4. En **Kino TV**: abrí **Ajustes → Plugins → Instalar desde URL / GitHub** e ingresá `tu-usuario/kino-plugin-shinchaneros` (o la URL completa `https://raw.githubusercontent.com/tu-usuario/kino-plugin-shinchaneros/main/kino-plugin.json`).

### Opción 2: Validar localmente con el SDK oficial (opcional)

Si tenés Node.js 18+, podés clonar [kinotvapp/kino-plugin-sdk](https://github.com/kinotvapp/kino-plugin-sdk), copiar su carpeta `sdk/` junto a este plugin y ejecutar:

```bash
node sdk/validate.mjs .
node sdk/run.mjs . home
node sdk/run.mjs . episodes sc:season:1
node sdk/run.mjs . resolve sc:ep:1:1
```
