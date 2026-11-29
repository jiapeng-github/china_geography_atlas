"""Pack the baked data and viewer into one HTML file for Android and browsers."""
import base64
import json
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image

from bake import shapes, yangtze_distance_mask, yellow_study_mask
from relief_mask import build_relief_mask

folder = Path(__file__).resolve().parent
cache = Path(sys.argv[1])
bundle = folder / 'bundle'
bundle.mkdir(exist_ok=True)
studies = folder / 'studies'
study_names = ('profile', 'rivers', 'basins', 'compass', 'edge', 'coast', 'relief', 'ridge', 'lakes', 'canal', 'measure')


def uri(data, subtype):
    return f'data:image/{subtype};base64,' + base64.b64encode(data).decode()


assets = {
    'shelfPreviews': {
        image.stem: uri(image.read_bytes(), 'webp')
        for image in sorted((folder / 'shelf_art').glob('*.webp'))
    },
    'placePreviews': {
        preview.stem: uri(preview.read_bytes(), 'webp')
        for preview in sorted((folder / 'previews').glob('*.webp'))
    },
    'shortcutPreviews': {
        place: uri((folder / 'shortcut_art' / (place + '.webp')).read_bytes(), 'webp')
        for place in ('plateau', 'basin', 'yangtze')
    }
}
for place in ('basin', 'tarim'):
    assets[f'{place}Study'] = uri((studies / f'{place}.webp').read_bytes(), 'webp')
for key, filename in {
    'compassNational': 'compass-national.webp',
    'coastHainan': 'coast-hainan.webp',
    'coastShandong': 'coast-shandong.webp',
    'lakeQinghai': 'lake-qinghai.webp',
    'lakePoyang': 'lake-poyang.webp',
}.items():
    assets[key] = uri((studies / filename).read_bytes(), 'webp')
with BytesIO() as output:
    build_relief_mask(cache).save(output, 'PNG', optimize=True)
    assets['reliefMask'] = uri(output.getvalue(), 'png')
rivers = shapes(cache/'rivers.zip')
for key, make_mask in [('riverDistance',yangtze_distance_mask), ('yellowRiverMask',yellow_study_mask)]:
    with BytesIO() as output:
        make_mask(rivers).save(output, 'PNG')
        assets[key] = uri(output.getvalue(), 'png')
for area in ['china', 'detail']:
    for layer, extension in [('height','png'), ('color','webp')]:
        assets[area + layer.title()] = uri((cache / f'{area}-{layer}.{extension}').read_bytes(), extension)
with Image.open(cache/'china-color.webp') as terrain:
    w,h=terrain.size
    inset=terrain.crop((int((105-60)/90*w),int((60-24)/60*h),int((124-60)/90*w),int((60-2)/60*h)))
    inset.thumbnail((230,220),Image.Resampling.LANCZOS)
    output=BytesIO();inset.save(output,'WEBP',quality=92)
    assets['southInset']=uri(output.getvalue(),'webp')

html=(folder/'screen.html').read_text()
flight=(folder/'flight.js').read_text()
flight=flight.replace('/*SHELF_SCRIPT*/', (folder/'shelf.js').read_text())
flight=flight.replace('/*RELIEF_SHADER*/', (studies/'relief-shader.js').read_text())
flight=flight.replace('/*RIDGE_SHADER*/', (studies/'ridge-shader.js').read_text())
flight=flight.replace('/*PROFILE_SHADER*/', (studies/'profile-shader.js').read_text())
flight=flight.replace('/*STUDY_SCRIPTS*/', '\n'.join((studies/f'{name}.js').read_text() for name in study_names))
styles=(folder/'flight.css').read_text()+'\n'+(folder/'shelf.css').read_text()+'\n'+'\n'.join((studies/f'{name}.css').read_text() for name in study_names)
replacements={
    '/*ATLAS_CSS*/': styles,
    '<!--STUDY_PANELS-->': '\n'.join((studies/f'{name}.html').read_text() for name in study_names),
    '__MAP_ASSETS__': json.dumps(assets, separators=(',',':')),
    '/*THREE_LIBRARY*/': (cache/'three.min.js').read_text(),
    '/*ATLAS_FLIGHT*/': flight,
}
for token, value in replacements.items():
    assert html.count(token)==1
    html=html.replace(token,value)
credits = """
Mapzen Terrain Tiles. ETOPO1: NOAA/NCEI. SRTM, GMTED2010 and 3DEP: USGS.
ArcticDEM data were created from DigitalGlobe imagery with NSF awards 1043681, 1559691 and 1542736.
Australian terrain © Commonwealth of Australia (Geoscience Australia) 2017. Austrian terrain © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich.
Canadian terrain contains information licensed under the Open Government Licence – Canada. EU-DEM was produced using Copernicus data and information funded by the European Union.
Mexican terrain: INEGI, Continental relief, 2016. New Zealand terrain Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government. All rights reserved.
Norwegian terrain © Kartverket. UK terrain © Environment Agency copyright and/or database right 2015. All rights reserved.
Full source credits and licenses: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
Hydrography and land: Made with Natural Earth. Public domain.
China outline and South China Sea cartographic marks: DataV.GeoAtlas national regional dataset.
"""
html=html.replace('</body>','<!--\n'+credits+(cache/'three-license.txt').read_text()+'\n-->\n</body>')
target=bundle/'index.html'
target.write_text(html)
print(f'{target} ({target.stat().st_size:,} bytes)')
