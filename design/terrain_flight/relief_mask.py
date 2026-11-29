"""Bake the three elevation bands used by the relief study into a small texture."""
from pathlib import Path

import numpy as np
from PIL import Image

# These shapes and the padding match the atlas coordinates in relief-shader.js.
COARSE_SIZE = (1801, 1201)
FINE_SIZE = (2451, 981)
PADDING = 8


def read_grid(path, expected_size):
    with Image.open(path) as raster:
        if raster.size != expected_size:
            raise ValueError(f"Unexpected elevation grid size for {path}: {raster.size}")
        channels = np.asarray(raster.convert('RGB'))
    meters = channels[..., 0].astype(np.int32) * 256 + channels[..., 1] - 12000
    return meters, channels[..., 2]


def classify(meters, flags):
    # Flags use the upper two bits for water and the lower six for national coverage.
    covered_land = ((flags >> 6) == 0) & ((flags & 63) >= 38)
    return np.stack((covered_land & (meters < 500),
                     covered_land & (meters >= 500) & (meters < 3000),
                     covered_land & (meters >= 3000)), axis=-1).astype(np.uint8) * 255


def blend_detail_margin(coarse, fine):
    """Apply the renderer's 0.45° blend to the detail grid's boundary pixels."""
    width, height = FINE_SIZE
    longitude, latitude = np.meshgrid(np.linspace(80, 115, width),
                                      np.linspace(39, 25, height))
    margin = np.minimum.reduce([longitude - 80, 115 - longitude,
                                latitude - 25, 39 - latitude])
    edge = (margin > 0) & (margin < .45)
    lon, lat = longitude[edge], latitude[edge]
    x = (lon - 60) * (COARSE_SIZE[0] - 1) / 90
    y = (60 - lat) * (COARSE_SIZE[1] - 1) / 60
    i, j = x.astype(int), y.astype(int)
    u, v = x - i, y - j
    base = ((1 - u) * coarse[j, i] + u * coarse[j, i + 1]) * (1 - v)
    base += ((1 - u) * coarse[j + 1, i] + u * coarse[j + 1, i + 1]) * v
    weight = margin[edge] / .45
    weight = weight * weight * (3 - 2 * weight)
    blended = fine.astype(np.float32)
    blended[edge] = base + (fine[edge] - base) * weight
    return blended


def build_relief_mask(cache):
    cache = Path(cache)
    coarse, coarse_flags = read_grid(cache / 'china-height.png', COARSE_SIZE)
    fine, fine_flags = read_grid(cache / 'detail-height.png', FINE_SIZE)
    layers = [
        classify(blend_detail_margin(coarse, fine), fine_flags),
        classify(coarse, coarse_flags),
    ]
    # The border copies edge pixels so texture filtering never samples a different grid.
    padded = [np.pad(layer, ((PADDING, PADDING), (PADDING, PADDING), (0, 0)), mode='edge')
              for layer in layers]
    atlas = np.zeros((sum(layer.shape[0] for layer in padded), padded[0].shape[1], 3),
                     dtype=np.uint8)
    row = 0
    for layer in padded:
        height, width = layer.shape[:2]
        atlas[row:row + height, :width] = layer
        row += height
    return Image.fromarray(atlas)
