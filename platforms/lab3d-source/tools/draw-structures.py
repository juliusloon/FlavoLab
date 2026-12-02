import json
from pathlib import Path
from rdkit import Chem
from rdkit.Chem import Draw,rdMolDescriptors
root=Path(__file__).resolve().parents[1]
out=root/'public'/'molecules'
out.mkdir(exist_ok=True)
for name,formula in [('quercetin','C15H10O7'),('isoquercitrin','C21H20O12'),('rutin','C27H30O16')]:
    data=json.loads((root/'assets-source'/'molecules'/(name+'.json')).read_text())['PropertyTable']['Properties'][0]
    mol=Chem.MolFromSmiles(data['SMILES'])
    assert mol is not None and rdMolDescriptors.CalcMolFormula(mol)==formula
    drawer=Draw.rdMolDraw2D.MolDraw2DSVG(620,380)
    drawer.drawOptions().addStereoAnnotation=True
    drawer.DrawMolecule(mol)
    drawer.FinishDrawing()
    (out/(name+'.svg')).write_text(drawer.GetDrawingText())
    (out/(name+'.mol')).write_text(Chem.MolToMolBlock(mol))
manifest={name:{'cid':cid,'source':'https://pubchem.ncbi.nlm.nih.gov/compound/'+str(cid),'kind':'static-structure'} for name,cid in [('quercetin',5280343),('isoquercitrin',5280804),('rutin',5280805)]}
(out/'sources.json').write_text(json.dumps(manifest,indent=2))

# These indices refer to the archived CID 5280343 SMILES.
base=json.loads((root/'assets-source'/'molecules'/'quercetin.json').read_text())['PropertyTable']['Properties'][0]
q=Chem.MolFromSmiles(base['SMILES'])
def benzylate(mol,index):
    group=Chem.MolFromSmiles('Cc1ccccc1')
    offset=mol.GetNumAtoms()
    joined=Chem.RWMol(Chem.CombineMols(mol,group))
    joined.AddBond(index,offset,Chem.BondType.SINGLE)
    result=joined.GetMol()
    Chem.SanitizeMol(result)
    return result
def ketal(mol):
    joined=Chem.RWMol(mol)
    center=joined.AddAtom(Chem.Atom('C'))
    joined.AddBond(20,center,Chem.BondType.SINGLE)
    joined.AddBond(21,center,Chem.BondType.SINGLE)
    for _ in range(2):
        ring=Chem.MolFromSmiles('c1ccccc1')
        offset=joined.GetNumAtoms()
        joined=Chem.RWMol(Chem.CombineMols(joined.GetMol(),ring))
        joined.AddBond(center,offset,Chem.BondType.SINGLE)
    result=joined.GetMol()
    Chem.SanitizeMol(result)
    return result
for name,formula in [('protected-ketal','C28H18O7'),('protected-benzyl','C43H34O7'),('protected-ketal-benzyl','C35H24O7')]:
    mol=Chem.Mol(q)
    if name=='protected-benzyl':
        for i in [19,17,20,21]:mol=benzylate(mol,i)
    else:
        mol=ketal(mol)
        if name=='protected-ketal-benzyl':mol=benzylate(mol,19)
    assert rdMolDescriptors.CalcMolFormula(mol)==formula,(name,rdMolDescriptors.CalcMolFormula(mol))
    drawer=Draw.rdMolDraw2D.MolDraw2DSVG(720,440)
    drawer.DrawMolecule(mol,highlightAtoms=[20,21] if name=='protected-ketal' else [19,17,20,21] if name=='protected-benzyl' else [19,20,21])
    drawer.FinishDrawing()
    (out/(name+'.svg')).write_text(drawer.GetDrawingText())
    (out/(name+'.mol')).write_text(Chem.MolToMolBlock(mol))

manifest.update({name:{'source':'https://doi.org/10.1016/j.tet.2011.03.110','kind':'static-structure','startingStructureCID':5280343,'formula':formula}
    for name,formula in [('protected-ketal','C28H18O7'),('protected-benzyl','C43H34O7'),('protected-ketal-benzyl','C35H24O7')]})
(out/'sources.json').write_text(json.dumps(manifest,indent=2))
