# Packs the selection network for the app: python3 pack.py <efficient_sam_vitt.pt> <seg.wasm> <segr.wasm> <out.bin>
import sys,json,struct,numpy as np,torch
a=sys.argv[1:];w=torch.load(a[0],weights_only=True,map_location='cpu')['model']
w={k:v.float().numpy() for k,v in w.items()};out=b'';at={}
def put(name,b):
    global out;at[name]=len(out);out+=b;out+=bytes(-len(out)%16)
def lin(name,W,b): # co x ci
    co,ci=W.shape;c8=-(-co//8)*8;P=np.zeros((c8,ci),np.float32);P[:co]=W;B=np.zeros(c8,np.float32);B[:co]=b if b is not None else 0
    s=np.maximum(np.abs(P).max(1),1e-12)/127;Q=np.round(P/s[:,None]).astype(np.int8);put(name,b''.join(s[o:o+8].astype('<f4').tobytes()+B[o:o+8].astype('<f4').tobytes()+Q[o:o+8].T.tobytes() for o in range(0,c8,8)))
def nrm(name,k):put(name,np.concatenate([w[k+'.weight'],w[k+'.bias']]).astype('<f4').tobytes())
L=lambda name,k:lin(name,w[k+'.weight'],w.get(k+'.bias'))
E='image_encoder.';D='mask_decoder.';T=D+'transformer.'
mean=np.array([.485,.456,.406]);std=np.array([.229,.224,.225]);p=w[E+'patch_embed.proj.weight'];lin('patch',(p/std[None,:,None,None]).sum(1).reshape(192,256).astype(np.float32),w[E+'patch_embed.proj.bias']-(p.sum((2,3))*(mean/std)[None]).sum(1))
put('place',w[E+'pos_embed'][0,1:].astype('<f4').tobytes())
for i in range(12):
    b=f'{E}blocks.{i}.';nrm(f'e{i}n1',b+'norm1');nrm(f'e{i}n2',b+'norm2');q=w[b+'attn.qkv.weight'];c=w[b+'attn.qkv.bias']
    for j,k in enumerate('qkv'):lin(f'e{i}{k}',q[j*192:j*192+192],c[j*192:j*192+192])
    L(f'e{i}o',b+'attn.proj');L(f'e{i}a',b+'mlp.fc1');L(f'e{i}b',b+'mlp.fc2')
lin('neck0',w[E+'neck.0.weight'][:,:,0,0],None);nrm('neck1',E+'neck.1');lin('neck2',w[E+'neck.2.weight'].transpose(0,2,3,1).reshape(256,2304),None);nrm('neck3',E+'neck.3')
P='prompt_encoder.';put('waves',w[P+'pe_layer.positional_encoding_gaussian_matrix'].astype('<f4').tobytes());put('labels',np.concatenate([w[P+k+'.weight'] for k in('invalid_points','point_embeddings','bbox_top_left_embeddings','bbox_bottom_right_embeddings')]).astype('<f4').tobytes())
put('heads',np.concatenate([w[D+'iou_token.weight'],w[D+'mask_tokens.weight']]).astype('<f4').tobytes())
def att(name,k):
    for s,l in(('q','q_proj'),('k','k_proj'),('v','v_proj'),('o','out_proj')):L(name+s,f'{k}.{l}')
for i in range(2):
    b=f'{T}layers.{i}.';att(f'd{i}s',b+'self_attn');att(f'd{i}t',b+'cross_attn_token_to_image');att(f'd{i}i',b+'cross_attn_image_to_token');L(f'd{i}a',b+'mlp.layers.0.0');L(f'd{i}b',b+'mlp.fc')
    for j in range(1,5):nrm(f'd{i}n{j}',f'{b}norm{j}')
att('ft',T+'final_attn_token_to_image');nrm('fn',T+'norm_final_attn')
U=D+'final_output_upscaling_layers.'
for i,(ci,co) in enumerate(((256,64),(64,32))):lin(f'u{i}',w[f'{U}{i}.0.weight'].transpose(2,3,1,0).reshape(co*4,ci),np.tile(w[f'{U}{i}.0.bias'],4))
nrm('un',U+'0.1')
for i in range(1,4):
    b=f'{D}output_hypernetworks_mlps.{i}.'
    for j,k in enumerate(('layers.0.0','layers.1.0','fc')):L(f'h{i}{j}',b+k)
for j,k in enumerate(('layers.0.0','layers.1.0','fc')):L(f'q{j}',D+'iou_prediction_head.'+k)
wa=[open(f,'rb').read() for f in a[1:3]];h=json.dumps({'wasm':[len(x) for x in wa],'size':len(out),'at':at},separators=(',',':')).encode();h+=b' '*(-(len(h)+4)%16)
body=b''.join(x for x in wa);body+=bytes(-(len(h)+4+len(body))%16);open(a[3],'wb').write(struct.pack('<I',len(h))+h+body+out);print(len(out)/1e6,'MB')
