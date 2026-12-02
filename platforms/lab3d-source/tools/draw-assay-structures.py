
import json,urllib.request
from pathlib import Path
from rdkit import Chem
from rdkit.Chem import Draw,rdMolDescriptors
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'public/molecules/sources.json').read_text())
for name,cid,formula in [('hesperidin',10621,'C28H34O15'),('naringin',442428,'C27H32O14'),('pnprha',3082141,'C12H15NO7')]:
 url=f'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/property/IsomericSMILES/JSON'
 data=json.load(urllib.request.urlopen(url,timeout=30))
 (root/'assets-source/molecules'/f'{name}.json').write_text(json.dumps(data,indent=2))
 row=data['PropertyTable']['Properties'][0]
 mol=Chem.MolFromSmiles(row.get('SMILES') or row.get('IsomericSMILES'))
 assert rdMolDescriptors.CalcMolFormula(mol)==formula
 drawer=Draw.rdMolDraw2D.MolDraw2DSVG(720,440)
 drawer.drawOptions().addStereoAnnotation=True;drawer.DrawMolecule(mol);drawer.FinishDrawing()
 (root/'public/molecules'/f'{name}.svg').write_text(drawer.GetDrawingText())
 (root/'public/molecules'/f'{name}.mol').write_text(Chem.MolToMolBlock(mol))
 manifest[name]={'cid':cid,'formula':formula,'source':f'https://pubchem.ncbi.nlm.nih.gov/compound/{cid}','kind':'static-structure'}
(root/'public/molecules/sources.json').write_text(json.dumps(manifest,indent=2))
