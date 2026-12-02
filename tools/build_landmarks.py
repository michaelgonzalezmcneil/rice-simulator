"""Fit roof tiers and canopy crowns from USGS TX_Coastal_B1_2018 EPT LAZ nodes.

Input is the set of EPSG:3857 EPT nodes intersecting the Quad (all LODs).
Run with laspy[lazrs], numpy, scipy, shapely and pyproj installed.
"""
import argparse
import json
from pathlib import Path

import laspy
import numpy as np
from pyproj import Transformer
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely import contains_xy, union_all
from shapely.geometry import Polygon, box

ROOT = Path(__file__).resolve().parents[1]
def sample(files):
    to_geo = Transformer.from_crs(3857, 4326, always_xy=True)
    chunks = []
    for path in files:
        cloud = laspy.read(path)
        lon, lat = to_geo.transform(cloud.x, cloud.y)
        east, north = (lon+95.39783)*96600, (lat-29.71902)*111000
        x, z = -.88*east-.475*north, .475*east-.88*north
        keep = (x>-76)&(x<294)&(z>-96)&(z<104)
        chunks.append(np.column_stack((x[keep],z[keep],np.asarray(cloud.z)[keep],
                                       np.asarray(cloud.classification)[keep])))
    pts = np.concatenate(chunks)
    ground = pts[pts[:,3]==2]
    _, near = cKDTree(ground[:,:2]).query(pts[:,:2],k=3)
    pts[:,2] -= np.median(ground[near,2],axis=1)
    return pts

def fit(pts):
    x,z,h,c = pts.T
    footprints = [(name, Polygon(shell, holes).buffer(0)) for name, _, shell, holes
                  in json.loads((ROOT/'src/campus.json').read_text())['buildings']]
    buildings = dict(footprints)
    def roof(name):
        return contains_xy(buildings[name].buffer(-1),x,z)&(h>4)&(h<50)
    library = roof('Fondren Library')
    lovett = roof('Lovett Hall')
    tiers = []
    # Compare locally supported rooftop elevations on a four-meter grid.
    base = round(float(np.percentile(h[library],15)),1)
    for level in range(2,24,2):
        cells = []
        for a in range(200,284,4):
            for b in range(-64,28,4):
                heights = h[library&(x>=a)&(x<a+4)&(z>=b)&(z<b+4)]
                if len(heights)>=5 and np.median(heights)>=base+level:
                    cells.append(box(a,b,a+4,b+4))
        region=union_all(cells).intersection(buildings['Fondren Library'])
        for polygon in getattr(region,'geoms',[region]):
            if polygon.area>30:
                tiers.append([level,[[round(a,1),round(b,1)] for a,b in polygon.simplify(.6).exterior.coords[:-1]]])
    outside=~contains_xy(union_all([p for _,p in footprints]).buffer(2.5),x,z)
    # The redesign cleared the central lawn. Preserve the mature perimeter.
    lawn=(x>12)&(x<195)&(z>-24-.07*x)&(z<24-.07*x)
    keep=outside&~lawn&(c!=2)&(c!=6)&(h>3)&(h<32)
    grid=np.zeros((370,200))
    i,j=(x[keep]+76).astype(int),(z[keep]+96).astype(int)
    np.maximum.at(grid,(i,j),h[keep])
    smooth=ndimage.gaussian_filter(ndimage.maximum_filter(grid,size=3),1.6)
    peaks=np.argwhere((smooth==ndimage.maximum_filter(smooth,size=11))&(smooth>5))
    active=np.argwhere(grid>3)
    distance, cluster=cKDTree(peaks).query(active)
    crowns=[]
    for n,peak in enumerate(peaks):
        points=active[(cluster==n)&(distance<11)]
        if len(points)<20:continue
        a,b=peak-[76,96]
        rx,rz=np.clip(np.ptp(points,axis=0)/2,2,10)
        crowns.append([int(a),int(b),round(float(np.percentile(grid[tuple(points.T)],96)),1),float(rx),float(rz)])
    return dict(lovettWing=round(float(np.percentile(h[lovett&(abs(z)>15)],80)),1),
                lovettCenter=round(float(np.percentile(h[lovett&(abs(z)<5)],85)),1),
                libraryBase=base,libraryTiers=tiers,crowns=crowns)

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('nodes',nargs='+',type=Path)
    args=parser.parse_args()
    result=fit(sample(sorted(args.nodes)))
    (ROOT/'src/landmarks.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
    print({k:len(v) if isinstance(v,list) else v for k,v in result.items()})
