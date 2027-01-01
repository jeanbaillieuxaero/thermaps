# Thermaps

Adresse : https://jeanbaillieuxaero.github.io/thermaps/

Carte 3D des thermiques probables pour le parapente en France, utilisable sans réseau. Prototype non commercial : ne pas s'y fier pour décider d'un vol.

## Sources
- Points de déclenchement (Pyrénées) : [thermal.kk7.ch](https://thermal.kk7.ch), M. von Känel, CC BY-NC-SA 4.0, usage non commercial. Le fichier `data/chaine/kk7.json` en est tiré (position et probabilité) et reste sous cette licence.
- Décollages : terrains de pratique de la FFVL, data.gouv.fr, Licence Ouverte 2.0.
- Météo : Météo-France AROME et Copernicus ERA5 via Open-Meteo, CC BY 4.0.
- Relief : Terrain Tiles (Mapzen, AWS). Sol : ESA WorldCover 2021, CC BY 4.0.
- Photos du sol : données Copernicus Sentinel-2 modifiées (2022 à 2025), été, sans nuages.
- Noms de sommets, cols, localités et rivières : © contributeurs OpenStreetMap, via Overture Maps, licence ODbL (`noms.gz` et `d*.bin` dans `data/`).
- Police Barlow : SIL Open Font License (`polices/LICENSE`). Three.js : licence MIT.
