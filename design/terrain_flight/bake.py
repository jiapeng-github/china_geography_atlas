"""Bake the offline China relief sheet from Mapzen, Natural Earth and DataV.

Run with Python, Pillow and NumPy. The argument is a download/build cache.
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import struct
from urllib.request import urlretrieve
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter


def inputs(cache):
    files = {}
    for level, xs, ys in [(2, range(4), range(4)), (5, range(22, 29), range(9, 16)),
                          (7, range(92, 106), range(48, 56))]:
        for x in xs:
            for y in ys:
                name = f'{x}_{y}.png' if level == 5 else f'{level}_{x}_{y}.png'
                files[name] = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{level}/{x}/{y}.png'
    natural_earth = 'https://naturalearth.s3.amazonaws.com'
    files.update({
        'land.zip': f'{natural_earth}/50m_physical/ne_50m_land.zip',
        'lakes.zip': f'{natural_earth}/50m_physical/ne_50m_lakes.zip',
        'rivers.zip': f'{natural_earth}/10m_physical/ne_10m_rivers_lake_centerlines.zip',
        'three.min.js': 'https://unpkg.com/three@0.160.0/build/three.min.js',
        'three-license.txt': 'https://unpkg.com/three@0.160.0/LICENSE',
        'china-boundary.json': 'https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json',
    })

    def download(item):
        name, url = item
        path = cache / name
        if not path.exists():
            temp = path.with_suffix('.part')
            urlretrieve(url, temp)
            temp.replace(path)

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(download, files.items()))


def mosaic(cache, level, xs, ys):
    grid = np.empty((256 * len(ys), 256 * len(xs)), dtype=np.float32)
    for row, y in enumerate(ys):
        for col, x in enumerate(xs):
            name = f'{x}_{y}.png' if level == 5 else f'{level}_{x}_{y}.png'
            with Image.open(cache / name) as tile:
                rgb = np.asarray(tile.convert('RGB'), dtype=np.float32)
            grid[row*256:(row+1)*256, col*256:(col+1)*256] = (
                rgb[..., 0] * 256 + rgb[..., 1] + rgb[..., 2] / 256 - 32768
            )
    return grid


def bilinear(grid, x, y):
    x = np.clip(x, 0, grid.shape[1]-1.001)
    y = np.clip(y, 0, grid.shape[0]-1.001)
    i, j = x.astype(int), y.astype(int)
    a, b = x-i, y-j
    return ((1-b)*((1-a)*grid[j,i] + a*grid[j,i+1])
            + b*((1-a)*grid[j+1,i] + a*grid[j+1,i+1]))


def elevations(world, china, lon, lat):
    x = (lon+180)/360 * 1024
    y = (1 - np.arcsinh(np.tan(np.deg2rad(np.clip(lat, -85.05, 85.05))))/np.pi)*512
    base = bilinear(world, x-.5, y-.5)
    xx, yy = x*8-22*256-.5, y*8-9*256-.5
    # Feather the regional dataset into the continental background over eight pixels.
    weight = np.clip(np.minimum(xx, china.shape[1]-1-xx)/8, 0, 1)
    weight = weight * np.clip(np.minimum(yy, china.shape[0]-1-yy)/8, 0, 1)
    return (base*(1-weight) + bilinear(china, xx, yy)*weight).astype('float32')


def shapes(path):
    """Read just the points, bounding boxes and attributes needed for the water layers."""
    with ZipFile(path) as archive:
        shp = archive.read(next(n for n in archive.namelist() if n.endswith('.shp')))
        dbf = archive.read(next(n for n in archive.namelist() if n.endswith('.dbf')))
    header, row_size = struct.unpack_from('<HH', dbf, 8)
    fields, pos = {}, 1
    for offset in range(32, header-1, 32):
        name = dbf[offset:offset+11].split(b'\0')[0].decode()
        width = dbf[offset+16]
        fields[name] = (pos, pos+width)
        pos += width
    records = []
    offset = 100
    while offset < len(shp):
        number, words = struct.unpack_from('>ii', shp, offset)
        record = memoryview(shp)[offset+8:offset+8+words*2]
        offset += 8+words*2
        if struct.unpack_from('<i', record)[0] not in (3, 5):
            continue
        bounds = struct.unpack_from('<4d', record, 4)
        part_count, count = struct.unpack_from('<ii', record, 36)
        indices = list(struct.unpack_from('<'+'i'*part_count, record, 44)) + [count]
        points = np.frombuffer(record, dtype='<f8', offset=44+part_count*4).reshape(-1, 2)
        db_row = dbf[header+(number-1)*row_size:header+number*row_size]
        meta = {k: db_row[s:e].decode('utf8', 'replace').strip('\0 ')
                for k,(s,e) in fields.items() if k in ('name_en','name_zh','scalerank')}
        rings = [points[a:b] for a,b in zip(indices, indices[1:])]
        records.append((bounds, meta, rings))
    return records


def yangtze_distance_mask(records):
    """Distance to each recorded main-stem part in texels; never bridge parts."""
    west, south, east, north = 90, 25, 120, 35
    density, reach = 96, 32
    width, height = (east-west)*density, (north-south)*density
    field = np.full((height, width), reach, dtype=np.float32)
    names = {'沱沱河', '通天河', '金沙江', '长江'}
    for _, properties, parts in records:
        if properties['name_zh'] not in names:
            continue
        for part in parts:
            # Texture samples are centered half a texel from their geographic edges.
            points = np.column_stack(((part[:, 0]-west)*density-.5, (north-part[:, 1])*density-.5))
            for (ax, ay), (bx, by) in zip(points, points[1:]):
                dx, dy = bx-ax, by-ay
                length2 = dx*dx+dy*dy
                if not length2:
                    continue
                left = max(0, int(np.floor(min(ax, bx)-reach)))
                top = max(0, int(np.floor(min(ay, by)-reach)))
                right = min(width, int(np.ceil(max(ax, bx)+reach))+1)
                bottom = min(height, int(np.ceil(max(ay, by)+reach))+1)
                y, x = np.ogrid[top:bottom, left:right]
                along = np.clip(((x-ax)*dx + (y-ay)*dy)/length2, 0, 1)
                distance = np.hypot(x-ax-along*dx, y-ay-along*dy)
                tile = field[top:bottom, left:right]
                np.minimum(tile, distance, out=tile)
    pixels = np.rint(field * (255/reach)).astype('uint8')
    return Image.fromarray(pixels)


def yellow_study_mask(records):
    """Build a two-channel distance and dash mask for the recorded Yellow River parts."""
    west, south, east, north = 95, 32, 120, 42
    density, reach = 96, 32
    width, height = (east-west)*density, (north-south)*density
    distances = np.full((height, width), reach, dtype=np.float32)
    dashes = np.zeros((height, width), dtype=np.float32)
    for _, properties, parts in records:
        if properties['name_zh'] != '黄河':
            continue
        for part in parts:
            points = np.column_stack(((part[:, 0]-west)*density-.5, (north-part[:, 1])*density-.5))
            deltas = np.diff(part, axis=0)
            scale = np.cos(np.deg2rad((part[:-1,1]+part[1:,1])*.5))
            lengths = 111.195*np.hypot(deltas[:,0]*scale, deltas[:,1])
            starts = np.concatenate(([0], np.cumsum(lengths)))
            for index, ((ax, ay), (bx, by)) in enumerate(zip(points, points[1:])):
                dx, dy = bx-ax, by-ay
                length2 = dx*dx+dy*dy
                if not length2:
                    continue
                left = max(0, int(np.floor(min(ax, bx)-reach)))
                top = max(0, int(np.floor(min(ay, by)-reach)))
                right = min(width, int(np.ceil(max(ax, bx)+reach))+1)
                bottom = min(height, int(np.ceil(max(ay, by)+reach))+1)
                y, x = np.ogrid[top:bottom, left:right]
                along = np.clip(((x-ax)*dx + (y-ay)*dy)/length2, 0, 1)
                distance = np.hypot(x-ax-along*dx, y-ay-along*dy)
                tile = distances[top:bottom, left:right]
                nearest = distance < tile
                phase = ((starts[index]+along*lengths[index])/47) % 1
                dashes[top:bottom, left:right][nearest] = .5-.5*np.cos(2*np.pi*phase[nearest])
                tile[nearest] = distance[nearest]
    rgb = np.zeros((height, width, 3), dtype=np.uint8)
    rgb[..., 0] = np.rint(distances*(255/reach)).astype('uint8')
    rgb[..., 1] = np.rint(dashes*255).astype('uint8')
    return Image.fromarray(rgb)


def masks(layers, bounds, size):
    west, south, east, north = bounds
    width, height = size
    masks_by_name = {}
    for name, records in layers.items():
        canvas = Image.new('L', size)
        draw = ImageDraw.Draw(canvas)
        for (left, bottom, right, top), properties, parts in records:
            if right < west or left > east or bottom > north or top < south:
                continue
            rank = int(properties.get('scalerank') or 0)
            major = properties.get('name_zh') in {'长江', '金沙江', '黄河'}
            if name == 'rivers' and rank > 7:
                continue
            for part in parts:
                p = np.empty_like(part)
                p[:,0] = (part[:,0]-west)/(east-west)*(width-1)
                p[:,1] = (north-part[:,1])/(north-south)*(height-1)
                coords = [tuple(row) for row in p]
                if name == 'rivers':
                    stroke = (3 if east-west>65 else 2) if major and width>2000 else 1
                    draw.line(coords, fill=233 if major else max(45, 148-12*rank), width=stroke)
                else:
                    signed = (part[:-1,0]*part[1:,1] - part[1:,0]*part[:-1,1]).sum()
                    draw.polygon(coords, fill=255 if signed < 0 else 0)
        masks_by_name[name] = canvas
    return masks_by_name


STOPS = [-500, 0, 170, 480, 950, 1600, 2400, 3300, 4300, 5100, 5700, 6700, 8900]
COLORS = [[107,159,130], [111,166,136], [146,184,139], [172,192,136],
          [203,197,139], [215,187,134], [207,165,121], [193,153,124],
          [182,150,131], [185,164,149], [219,209,193], [247,243,229], [255,253,249]]

def national_masks(cache,bounds,size):
    west,south,east,north=bounds
    width,height=size
    country=Image.new('L',size); maritime=Image.new('L',size)
    land_draw=ImageDraw.Draw(country); line_draw=ImageDraw.Draw(maritime)
    for feature in json.loads((cache/'china-boundary.json').read_text())['features']:
        geometry=feature['geometry']
        polygons=geometry['coordinates'] if geometry['type']=='MultiPolygon' else [geometry['coordinates']]
        is_land=bool(feature['properties'].get('name'))
        for polygon in polygons:
            for i,ring in enumerate(polygon):
                coords=[((lon-west)/(east-west)*(width-1),(north-lat)/(north-south)*(height-1)) for lon,lat in ring]
                if is_land:
                    land_draw.polygon(coords,fill=255 if i==0 else 0)
                elif i==0:
                    line_draw.polygon(coords,fill=245,outline=255,width=2)
    return country,maritime


def bake_area(cache, sample, layers, name, bounds, texture_size, height_size):
    west, south, east, north = bounds
    width, height = texture_size
    lon = np.linspace(west, east, width)[None,:]
    lat = np.linspace(north, south, height)[:,None]
    z = sample(lon, lat)
    mask = masks(layers, bounds, texture_size)
    country,maritime = national_masks(cache,bounds,texture_size)
    alpha=np.asarray(country.filter(ImageFilter.GaussianBlur(.52)),dtype=np.float32)/255
    pen=np.asarray(maritime.filter(ImageFilter.GaussianBlur(.55)),dtype=np.float32)/255
    pixels_per_degree=width/(east-west)
    shadow_image=ImageChops.offset(country,int(pixels_per_degree*.14),int(pixels_per_degree*.18))
    shadow=np.asarray(shadow_image.filter(ImageFilter.GaussianBlur(pixels_per_degree*.14)),dtype=np.float32)/255
    inset=np.asarray(country.filter(ImageFilter.MinFilter(3)),dtype=np.float32)/255
    outline=np.maximum(0,alpha-inset)
    small=country.resize((max(2,width//8),max(2,height//8)),Image.Resampling.BOX)
    # The sea retains more color near the coast; distant context blends into the map sheet.
    vicinity=small.filter(ImageFilter.MaxFilter(23)).filter(ImageFilter.GaussianBlur(11)).resize(texture_size,Image.Resampling.BILINEAR)
    coast_weight=.34+.66*np.asarray(vicinity,dtype=np.float32)/255
    land = np.array(mask['land']) > 127
    gy, gx = np.gradient(z)
    gx /= (111320*(east-west)/(width-1)*np.maximum(.16, np.cos(np.deg2rad(lat))))
    gy /= 111320*(north-south)/(height-1)
    # Northwest illumination and broader ridge shadows keep valleys legible at tablet scale.
    slope = .70*gx + .72*gy
    broad = np.array(Image.fromarray(z.astype('float32')).resize((max(1,width//4), max(1,height//4)),
                     Image.Resampling.BOX).resize(texture_size, Image.Resampling.BILINEAR))
    shade = np.clip(slope*2.5 + np.clip((z-broad)/1700,-.13,.11), -.43, .32)
    if name == 'detail':
        # Cast short soft relief shadows from the northwest at regional map scale.
        shade = np.clip(slope*1.45 + np.clip((z-broad)/2700,-.065,.075),-.31,.24)
        occlusion = np.zeros_like(z)
        for steps in (3,7,13):
            source = np.roll(np.roll(z,steps,0),steps,1)
            excess = np.maximum(0, source-z-steps*70)
            occlusion = np.maximum(occlusion, np.minimum(.08,excess/(3000+steps*140)))
        shade = np.clip(shade-occlusion,-.37,.24)
    stream = np.asarray(mask['rivers'].filter(ImageFilter.GaussianBlur(.34)), dtype=np.float32)/255
    lake = np.asarray(mask['lakes'], dtype=np.float32)/255
    shore = np.array(mask['land'].filter(ImageFilter.GaussianBlur(1.3)), dtype=np.float32)/255
    depth = np.clip(-z/4500, 0, 1)**.50
    grid_width=(east-west)/(width-1)*.55
    graticule=np.logical_or(np.abs((lon+2.5)%5-2.5)<grid_width,np.abs((lat+2.5)%5-2.5)<grid_width)
    margin=np.minimum(np.minimum(lon-60,150-lon),np.minimum(lat,60-lat))
    fade=np.clip(margin/4,0,1)
    image = np.empty((height,width,3), np.uint8)
    for c in range(3):
        base = np.interp(z, STOPS, np.array(COLORS)[:,c]).astype('float32')
        relief = base*(1+shade)
        relief += np.maximum(-shade,0)*[0,5,28][c]
        relief = relief*(1-stream) + [47,132,156][c]*stream
        relief = relief*(1-lake) + [102,176,183][c]*lake
        sea = [189,218,214][c]*(1-depth) + [158,199,203][c]*depth
        sea = sea*(1-.25*shore) + [223,237,218][c]*.25*shore
        sea = sea*coast_weight + [225,234,224][c]*(1-coast_weight)
        paper_land=[231,232,216][c]*.935+relief*.065
        paper=np.where(land,paper_land,sea) - graticule*3.5
        paper=paper*(1-pen*.76) + [106,145,149][c]*pen*.76
        paper=paper*(1-shadow*.20)
        surface=np.where(land,relief,[131,181,164][c])
        surface=surface*(1-outline*.31) + [244,233,198][c]*outline*.31
        composed=paper*(1-alpha)+surface*alpha
        image[...,c] = (composed*fade+[232,237,226][c]*(1-fade)).clip(0,255)
    Image.fromarray(image).save(cache / f'{name}-color.webp', quality=91, method=5)

    w,h = height_size
    ground = sample(np.linspace(west,east,w)[None,:], np.linspace(north,south,h)[:,None])
    encoded = np.uint16(np.clip(np.rint(ground)+12000,0,65535))
    water = np.asarray(mask['land'].resize(height_size,Image.Resampling.NEAREST)) < 128
    lake_grid = np.asarray(mask['lakes'].resize(height_size,Image.Resampling.NEAREST)) >= 128
    coverage=np.rint(np.asarray(country.resize(height_size,Image.Resampling.BILINEAR),dtype=np.float32)/255*63).astype('uint8')
    flags=np.where(water,128,np.where(lake_grid,64,0))+coverage
    pixels = np.stack((encoded//256, encoded%256, flags), axis=-1)
    Image.fromarray(pixels.astype('uint8')).save(cache / f'{name}-height.png', compress_level=7)
    print(name, texture_size, height_size, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path)
    cache = parser.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    inputs(cache)
    world = mosaic(cache, 2, range(4), range(4))
    china = mosaic(cache, 5, range(22,29), range(9,16))
    layers = {name: shapes(cache / f'{name}.zip') for name in ('land','lakes','rivers')}
    def normal(lon,lat):
        return elevations(world,china,lon,lat)
    bake_area(cache, normal, layers, 'china', (60,0,150,60), (3073,2049), (1801,1201))
    fine = mosaic(cache, 7, range(92,106), range(48,56))
    def detailed(lon,lat):
        x=(lon+180)/360*32768-92*256-.5
        y=(1-np.arcsinh(np.tan(np.deg2rad(lat)))/np.pi)*16384-48*256-.5
        return bilinear(fine,x,y).astype('float32')
    bake_area(cache, detailed, layers, 'detail', (80,25,115,39), (4096,1639), (2451,981))
