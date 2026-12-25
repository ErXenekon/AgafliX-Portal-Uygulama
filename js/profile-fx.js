// ============================================================
//  AgafliX — Profil efektleri (WebGL2): Alev, Elektrik, Kar, Yıldızlar, Sakura, Neon
//  Her efekt tek parça shader'dır. Ölçü birimi CSS pikselidir, sıfır noktası kartın sol üst köşesi.
// ============================================================

{
const FX_YAN = 20, FX_UST = 84, FX_ALT = 10;
const FX_ONCUL = `#version 300 es
precision highp float;
uniform vec2 uKart; uniform float uT, uOlcek, uBoy; uniform vec3 uKoyu, uOrta, uAcik, uIki; uniform float uUst;
out vec4 cikti;
float h1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*7.13+p.x); }
float gur(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float kosegur(vec2 p){ vec2 i=floor(p),f=fract(p); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,r=0.; for(int i=0;i<4;i++){ r+=a*gur(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return r; }
mat2 don(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float parca(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
#define KONUM vec2 p=vec2(gl_FragCoord.x/uOlcek-${FX_YAN}.,(uBoy-gl_FragCoord.y)/uOlcek-${FX_UST}.); float W=uKart.x,H=uKart.y,t=uT; float ic=min(min(p.x,W-p.x),p.y);
// Yuvarlak köşeli kenar: n dışarı uzaklık, s üst ortadan başlayan yol (sağ artı, sol eksi)
void kenar(vec2 p,out float n,out float s){
  vec2 b=uKart*.5,q=p-b,h=b-18.; float yon=q.x<0.?-1.:1.; q.x=abs(q.x); vec2 k=clamp(q,-h,h); k.x=max(k.x,0.); vec2 d=q-k;
  if(dot(d,d)<1e-6){ vec2 u=h-abs(q); if(u.x<u.y){ k.x=h.x; n=-18.-u.x; s=h.x+28.27+k.y+h.y; } else { n=-18.-u.y; s=q.y<0.?q.x:2.*(h.x+28.27+h.y)-q.x; } }
  else { n=length(d)-18.; float a=atan(d.x,-d.y); if(q.y<0.) s=k.x+18.*a+(d.x>0.&&k.y>-h.y?k.y+h.y:0.); else s=h.x+28.27+k.y+h.y+(a>1.5708?18.*(a-1.5708)+(h.x-k.x):0.); }
  s*=yon;
}
// Karta vuran ışık ISIK_SON'da sıfıra iner; birden kesilirse kartta dikdörtgen görünür
#define ISIK_SON 90.
float icson(float ic){ return smoothstep(ISIK_SON,ISIK_SON*.35,ic); }
// Uçuşan parçanın merkezi yazı ve düğmelerin üstüne giremez: dışarısı, 12 px pervaz ve kapağın üst şeridi serbest
float serbest(vec2 m){ return max(smoothstep(9.,2.,min(m.x,uKart.x-m.x)),smoothstep(40.,26.,m.y)*uUst); }
// Tuval sınırında yumuşak bitiş
float sinir(vec2 p){ return smoothstep(-${FX_UST}.,-${FX_UST-14}.,p.y)*smoothstep(-${FX_YAN}.,-${FX_YAN-6}.,p.x)*smoothstep(uKart.x+${FX_YAN}.,uKart.x+${FX_YAN-6}.,p.x)*smoothstep(uKart.y+${FX_ALT}.,uKart.y+${FX_ALT-5}.,p.y); }
`;
const FX = {};
FX.alev = `
// Tek dil: q.y yukarı. Dönen: kenara px uzaklık (içerisi artı), kökten uca konum, merkeze yakınlık
vec3 dil(vec2 q,float boy,float en,float egim,float kanca){
  float s=q.y/boy, as=max(0.,q.y-boy); if(as>12.||s<-.35) return vec3(-99.,1.,0.); s=min(s,1.); // as: ucun üstünde ışıma yumuşak söner
  float x=q.x-egim*q.y-kanca*boy*s*s;
  // İki kenar farklı: rüzgâr altı içbükey, rüzgâr üstü dolgun
  float r=max(0.,1.-s), sert=sign(kanca)*x>0.?1.5:.72;
  float w=s<0.?en*sqrt(max(0.,1.-s*s/.1225)):en*pow(r,sert);
  float d=w-abs(x)-as; return vec3(d,max(s,0.),d/en);
}
float kivilcim(vec2 q,float boy,float en,float kanca){ float s=clamp(q.y/boy,0.,1.); return en*pow(4.*s*(1.-s),1.5)*(1.3-.6*s)-abs(q.x-kanca*boy*s*s)-max(0.,abs(q.y-boy*.5)-boy*.5); }
float bir(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
float F; vec3 top3; // top3: ağırlıklı konum, yakınlık, ağırlık
void ekle(vec3 d,float k){ if(d.x<-40.) return; F=bir(F,d.x,k); float w=exp(clamp(d.x,-20.,20.)*.45); top3+=vec3(d.y,max(d.z,0.),1.)*w; }
float kok(float x){ float u=max(0.,18.-min(x,uKart.x-x)); return 18.-sqrt(max(0.,324.-u*u)); } // kartın üst çizgisi, köşede kıvrılır
void main(){
  KONUM
  if(ic>ISIK_SON){ cikti=vec4(0.); return; }
  float n,s; kenar(p,n,s); F=-99.; top3=vec3(0.); float K=-99.;
  float son=H*.82; // yan diller kartın dibine yakın biter
  if(n>-2.){
    float yk=max(0.,-p.y), a=1.4+.115*yk;
    vec2 q=p;
    q.x+=(gur(vec2(p.x*.026,p.y*.028+t*1.4))-.5)*a*3.+(gur(vec2(p.x*.08+9.,p.y*.07+t*2.8))-.5)*a;
    q.y+=(gur(vec2(p.x*.03+40.,p.y*.03+t*1.2))-.5)*a*2.;
    // Üst: diller köşelerden ortaya doğru akar, akarken büyür ve söner; iki akım ortada iç içe geçer
    if(p.y<64.) for(int yy=0;yy<2;yy++){
      float ay=yy==0?1.:-1., u=yy==0?q.x:W-q.x; if(u>W*.5+70.) continue;
      for(int k=0;k<3;k++){
        float ad=k==0?58.:k==1?27.:15., ak=t*(k==0?22.:k==1?31.:40.), c0=floor((u-ak)/ad);
        for(float i=-2.;i<=2.;i++){
          float c=c0+i, id=mod(c,97.)*7.3+float(k)*91.+float(yy)*431.; float T=1.9+1.5*h1(id), z=t/T+h1(id+5.);
          float ph=fract(z);
          float yu=(c+.5+(h1(id+9.)-.5)*.8)*ad+ak; if(yu<1.||yu>W*.5+34.) continue;
          float yer=yy==0?yu:W-yu;
          float kume=.6+1.15*pow(gur(vec2(yer*.013+3.,t*.22)),1.3);
          float can=smoothstep(0.,.34,ph)*(1.-smoothstep(.8,1.,ph)), kos=smoothstep(64.,8.,yu);
          float uc=smoothstep(1.,20.,yu)*smoothstep(W*.5+34.,W*.5-22.,yu); // köşede doğar, ortayı geçince söner
          float cirp=1.+.13*sin(t*(4.+5.*h1(id+7.))+id*2.1);
          float boy=((k==0?126.:k==1?58.:28.)*(.55+.7*h1(id+2.))*kume*(.42+.58*can)*cirp+8.)*(.25+.75*uc); boy=88.*(1.-exp(-boy/88.)); boy*=1.-.22*kos;
          float en=(k==0?33.:k==1?14.5:9.)*(.65+.6*h1(id+3.))*(.55+.45*can)*mix(.45,1.,uc);
          float kalk=smoothstep(.45,.8,ph)*smoothstep(1.,.8,ph)*boy*(k==0?.26:.13), yon=mix(-ay,h1(id+4.)>.35?-ay:ay,step(kos,.15));
          // Akıntının tersine yatar, ucu sallanır
          ekle(dil(vec2(q.x-yer,kok(yer)-q.y-kalk+3.),boy,en,yon*(.05+.26*h1(id+6.)),yon*(.14+.42*h1(id+8.))+.17*sin(t*5.+id*1.7)),k==0?9.:4.);
        }
      }
    }
    F-=max(0.,p.y-4.)*.12*max(0.,-min(p.x,W-p.x));
    // Yanlar: kenardan ayrı ayrı çıkıp yukarı yalayan küçük diller; aşağıda seyrek ve kısa
    if(p.y>-60.&&p.y<son){
      float sol=step(p.x,W*.5), x=sol>.5?-p.x:p.x-W; x+=(gur(vec2(p.y*.05+t*2.2,sol*9.))-.5)*3.;
      for(int k=0;k<2;k++){
        float ad=k==0?38.:23., ak=t*(k==0?34.:48.), c0=floor((p.y+ak)/ad);
        for(float i=-1.;i<=3.;i++){
          float c=c0+i, id=mod(c,97.)*5.7+sol*211.+float(k)*57.+500.; float T=1.2+.9*h1(id), z=t/T+h1(id+5.);
          float ph=fract(z);
          float y1=(c+.5+(h1(id+9.)-.5)*.8)*ad-ak, y0=y1, g=1.-y1/son; if(y1<17.||g<=0.) continue;
          float var=smoothstep(0.,.14,.5+.8*g-h1(id+1.)); if(var<=0.) continue;
          float can=smoothstep(0.,.3,ph)*(1.-smoothstep(.7,1.,ph));
          float boy=(k==0?90.:46.)*(.5+.75*h1(id+2.))*(.32+.68*g); boy*=var*smoothstep(9.,20.,boy); if(boy<2.) continue; boy*=(.45+.55*can)*(1.+.12*sin(t*(4.+5.*h1(id+7.))+id*2.1))*smoothstep(15.,44.,y1); float en=(k==0?13.5:8.)*(.7+.5*h1(id+3.))*(.5+.5*g)*(.4+.6*can);
          float sv=(y0-p.y)/boy, as=max(max(0.,sv-1.),-sv)*boy; if(as>12.) continue; sv=clamp(sv,0.,1.);
          // Dibi kenara boydan boya yapışık; yalnız son üçte biri ayrılıp yukarı kıvrılır
          float ay=max(0.,sv-.38)/.62, iy=(6.+7.*h1(id+4.)+2.5*sin(t*5.+id*1.7))*pow(ay,1.35)-.5;
          float w=en*(sv<.3?smoothstep(-.02,.3,sv):pow((1.-sv)/.7,1.05+.6*h1(id+17.))), d=min(x-iy+1.5,iy+w-x)-as;
          ekle(vec3(d,sv*1.02,clamp(1.05-(x-iy)/(w+.01),0.,1.)*.98),1.2);
        }
      }
    }
    if(p.y>0.&&p.y<son){ float x=n, g=1.-p.y/son, k=smoothstep(0.,22.,p.y)*(.4+1.5*gur(vec2(p.y*.045+t*1.5,step(p.x,W*.5)*9.)))*smoothstep(0.,.3,g); float so=smoothstep(.02,.42,g); k+=1.5*so*gur(vec2(p.y*.09+t*3.1,step(p.x,W*.5)*5.+30.))-2.2*(1.-so); ekle(vec3(k-x,mix(.55,.05,so*so),.95),1.); }
    F+=(gur(vec2(p.x*.17,p.y*.08+t*4.))-.5)*mix(1.,2.4,smoothstep(0.,-12.,p.y));
    float tepe=max(0.,-p.y-58.-10.*gur(vec2(p.x*.05,t))); F-=tepe*tepe*.05;
    F-=max(0.,max(-p.x,p.x-W)-14.5)*1.6; // tuval sınırına değmeden söner
    if(p.y<-10.) for(float i=0.;i<9.;i++){
      float z=t*(.42+.4*h1(i+300.))+h1(i+310.), ph=fract(z), r=i*5.3+mod(floor(z),83.)*3.1+400.;
      float bas=h1(r)*W, ac=(h1(r+1.)-.5)*2.4+ph*(h1(r+2.)-.5)*3.;
      vec2 e=vec2(p.x-bas-sin(t*2.+i)*7.*ph,-p.y-16.-38.*h1(r+3.)-ph*34.); e=mat2(cos(ac),-sin(ac),sin(ac),cos(ac))*e;
      float b=(8.+15.*h1(r+4.)*h1(r+4.))*smoothstep(0.,.15,ph)*(1.-ph*ph)+.01;
      K=max(K,kivilcim(e,b,b*.25,(h1(r+5.)-.5)*1.3));
    }
  }
  float ka=.6/uOlcek+.25, kart=smoothstep(-.3,.5,n); // kartın içine hiç girmez
  float S=top3.x/max(top3.z,1e-4), N=clamp(top3.y/max(top3.z,1e-4),0.,1.);
  vec2 eg=vec2(p.x+p.y*.45,p.y+t*34.); float ben=kosegur(eg*vec2(.085,.038))*.65+kosegur(eg*vec2(.19,.1)+7.)*.35;
  float yan=smoothstep(-6.,10.,p.y); float isi=N*(1.12-S)+(.5-ben)*mix(.42,.16,yan);
  vec3 renk=mix(uKoyu,uOrta,smoothstep(.0,.26,isi+.1-.35*smoothstep(.45,1.,S)));
  renk=mix(renk,uAcik,smoothstep(.42,mix(.52,.62,yan),isi));
  renk=mix(renk,vec3(1.,.985,.97),smoothstep(.8,.86,isi)*smoothstep(.26,.14,S));
  float govde=smoothstep(-ka,ka,F)*mix(1.,.04,smoothstep(.6,1.,S));
  float ks=smoothstep(-ka,ka,K)*.85*(1.-govde); renk=mix(renk,mix(uKoyu,uOrta,.7),ks/max(ks+govde,1e-4)); float a=(govde+ks)*kart;
  // Işık alevle birlikte hafif titrer
  float tit=.86+.1*sin(t*7.3)*sin(t*4.1)+.16*(gur(vec2(p.x*.012,t*2.6))-.5), inis=clamp(1.-p.y/son,0.,1.);
  float isik=0.;
  if(n<0.) isik=(exp(-p.y/34.)*.3+exp(-min(p.x,W-p.x)/13.)*.2*inis)*(.7+.6*gur(vec2(p.x*.013+3.,t*.22)))*icson(ic);
  else { float d=min(F,0.); isik=exp(d/1.6)*.3*step(-90.,F)+exp(-n/9.)*.16*(p.y<0.?1.:inis); }
  isik*=tit*sinir(p);
  vec3 is=mix(uOrta,uAcik,.25);
  cikti=vec4(renk*a+is*isik*(1.-a),a+isik*.3*(1.-a));
}`;
FX.elektrik = `
// Kırık yol: üç ölçekte köşeli sapma
float yol(float s,float e){ return (kosegur(vec2(s*.03,e))-.5)*26.+(kosegur(vec2(s*.09,e+9.))-.5)*15.+(kosegur(vec2(s*.27,e+21.))-.5)*5.; }
void main(){
  KONUM
  if(ic>ISIK_SON){ cikti=vec4(0.); return; }
  float n,s; kenar(p,n,s); float g=0., c=0., ince=0., parla=0.;
  for(int i=0;i<5;i++){
    float fi=float(i), z=t*(i<3?1.15+.2*fi:.8)+h1(fi+3.)*7., e=floor(z), ph=fract(z), r=fi*13.+mod(e,97.)*3.7, bas, uz, guc;
    if(i<3){ // Üstte uzun arklar: iki ucu karta değer, ortası havada
      bas=(fi-1.)*W*.27+(h1(r)-.5)*W*.16; uz=W*(.15+.09*h1(r+1.)); guc=smoothstep(0.,.06,ph)*smoothstep(.97,.72,ph)*(.8+.2*h1(floor(t*20.)+fi));
    } else { // Yanlarda ara sıra kısa çakma
      if(h1(r+5.)>.5) continue; float yon=i==3?-1.:1.; bas=yon*(W*.5+H*(.1+.55*h1(r))); uz=20.+16.*h1(r+1.); guc=smoothstep(0.,.03,ph)*smoothstep(.3,.08,ph);
    }
    if(guc<.01) continue;
    parla+=guc*(i<3?1.:0.)*exp(-pow((p.x-W*.5-bas)/(uz*1.1),2.));
    float u=(s-bas)/uz, as=max(0.,abs(u)-1.)*uz; if(as>26.) continue; float uu=clamp(u,-1.,1.), kub=1.-uu*uu;
    float gen=(i<3?1.:.5)*sqrt(kub), of=(i<3?13.+12.*h1(r+2.):4.)*kub;
    // Yol dört adımda bir sıçrar: elektrik akmaz, atlar
    float e2=r+floor(ph*4.)*.37, y=max(yol(s,e2)*gen+of,.4), eg=(yol(s+1.,e2)-yol(s-1.,e2))*.5*gen;
    float d=length(vec2(abs(n-y)/sqrt(1.+eg*eg),as)), en=(i<3?1.45:.95)*(.45+.55*kub);
    c=max(c,smoothstep(en+.55,en-.45,d)*guc); float uzk=length(vec2(n-y,as)); g+=guc*(1.5/(d+2.2)*smoothstep(24.,5.,uzk)+.2*exp(-uzk/9.)*smoothstep(26.,14.,uzk));
    // Dallar: ince, kırık, uca doğru sönen
    for(float b=0.;b<(i<3?6.:1.);b++){
      float rb=r+b*5.1+40., sb=bas+uz*((b+.5+(h1(rb)-.5)*.8)/3.-1.)*.86, ub=(sb-bas)/uz, kb=1.-ub*ub, nb=max(yol(sb,e2)*sqrt(kb)*(i<3?1.:.5)+(i<3?13.+12.*h1(r+2.):4.)*kb,.4);
      float boy=(i<3?14.+38.*h1(rb+1.):9.), v=(n-nb)/boy, av=max(max(0.,v-1.),-v)*boy; if(av>6.) continue; v=clamp(v,0.,1.);
      float k=(h1(rb+2.)-.5)*2.6, x=s-sb-k*(n-nb)-(kosegur(vec2(n*.16,rb))-kosegur(vec2(nb*.16,rb)))*15.;
      float egb=k+(kosegur(vec2(n*.16+.08,rb))-kosegur(vec2(n*.16-.08,rb)))*15., db=length(vec2(abs(x)/sqrt(1.+egb*egb),av)), eb=.85*(1.-v)+.1;
      ince=max(ince,smoothstep(eb+.6,eb-.4,db)*guc*(1.-.55*v)); g+=guc*(1.-v)*.55/(db+1.8)*smoothstep(6.,2.,db);
      // Çatal
      float v2=(v-.45)/.4; if(v2>0.&&v2<1.){ float x2=x-(v2*boy*.4)*(h1(rb+7.)>.5?1.:-1.)*(.8+.4*h1(rb+8.)); ince=max(ince,smoothstep(.75,.1,abs(x2)/1.4)*guc*(1.-v2)*.75); }
    }
  }
  float son=sinir(p); g*=son; c*=son; ince*=son; if(n<-1.){ g*=.0; c=0.; ince=0.; }
  float isik=n<0.?(exp(-p.y/26.)*.2*min(parla,1.2))*icson(ic):0.;
  float gg=1.-exp(-g*.75); vec3 r=uOrta*(gg*.62+isik); r=mix(r,mix(uOrta,uAcik,.6*ince),ince*.95); r=mix(r,mix(uOrta,mix(uAcik,vec3(1.),.4),smoothstep(.25,.85,c)),c);
  cikti=vec4(r,clamp(max(max(c,ince),max(gg*.4,isik*.4)),0.,1.));
}`;
FX.kar = `
// Dört ayrı kristal; k katlanmış köşe konumu, r yarıçap
float kristal(vec2 q,float r,float tur){
  float a=atan(q.y,q.x),l=length(q); a=abs(mod(a+.5236,1.0472)-.5236); vec2 k=l*vec2(cos(a),sin(a)); float d=parca(k,vec2(0.),vec2(r,0.));
  if(tur<1.){ d=min(d,parca(k,vec2(r*.42,0.),vec2(r*.7,r*.28))); d=min(d,parca(k,vec2(r*.7,0.),vec2(r*.9,r*.18))); } // dallı
  else if(tur<2.){ d=min(d,abs(k.x-r*.42)); d=min(d,length(k-vec2(r,0.))-r*.13); } // altıgen göbek, uçları noktalı
  else if(tur<3.){ d=min(k.x-r*.62,max(d-r*.1,0.)); d=max(d,-(abs(k.x-r*.36)-r*.05)); } // dolgun levha
  else { d=min(d,parca(k,vec2(r*.25,0.),vec2(r*.42,r*.24))); d=min(d,parca(k,vec2(r*.5,0.),vec2(r*.74,r*.34))); d=min(d,parca(k,vec2(r*.98,0.),vec2(r*.86,r*.14))); } // eğreltili, uçları oklu
  return d;
}
float yigin(float x){ return 5.+15.*pow(gur(vec2(x*.018+2.,1.)),1.4)+5.*gur(vec2(x*.07,4.))+9.*exp(-x/26.)+13.*exp(-(uKart.x-x)/38.); }
void main(){
  KONUM
  vec4 o=vec4(0.);
  for(int k=0;k<7;k++){
    // 0-3 yumuşak nokta, 4 önde büyük bulanık, 5-6 seyrek kristal
    float fk=float(k), hc=k<4?22.+fk*9.:k==4?92.:66.+(fk-5.)*31., v=k<4?15.+fk*8.:k==4?58.:30.+(fk-5.)*9.;
    vec2 q=p; q.y-=t*v; q.x-=t*(4.+fk*1.6)+sin(t*.5+fk+p.y*.012)*(6.+fk*2.); q+=fk*37.;
    vec2 c=floor(q/hc), f=(fract(q/hc)-.5)*hc; float r=h2(c+fk*11.), r2=h2(c+fk*7.+50.); if(r>(k<4?.72:.55)) continue;
    f-=(vec2(h2(c+3.),h2(c+8.))-.5)*hc*.5; float a;
    if(k<4){ float b=(.9+fk*.75)*(.6+1.*r2); a=exp(-dot(f,f)/(b*b))*(.4+.15*fk); }
    else if(k==4){ float b=7.+8.*r2; a=smoothstep(b,b*.2,length(f))*.17; }
    else { float R=mix(3.4,9.5,r2*r2); vec2 fd=don(t*(r-.28)*1.3+r*20.)*f; fd.y/=.62+.38*abs(cos(t*.6+r*30.)); a=smoothstep(.95,.15,kristal(fd,R,floor(h2(c+77.)*4.))-.06*R*.5)*smoothstep(R*1.4,R*1.2,length(fd))*mix(.95,.75,r2); }
    vec2 mr=p-f; a*=serbest(mr); if(k>4) a*=smoothstep(12.,8.,max(-mr.x,mr.x-W))*smoothstep(-74.,-66.,mr.y); vec3 w=mix(vec3(.76,.87,1.),vec3(1.),min(fk/4.,1.)); o=vec4(w*a+o.rgb*(1.-a),a+o.a*(1.-a));
  }
  // Kenarda biriken kar: hacimli, ışık sol üstten
  float x=clamp(p.x,-7.,W+7.), h=yigin(x)*pow(clamp(min(x+8.,W+8.-x)/22.,0.,1.),.5)*sqrt(max(0.,1.-pow(max(max(-p.x,p.x-W),0.),2.)/66.)), eg=yigin(x+2.)-yigin(x-2.);
  float sark=2.5+6.*pow(gur(vec2(x*.045,8.)),2.);
  float dis=max(max(-p.x,p.x-W),0.); sark+=9.*exp(-pow(min(x,W-x)/9.,2.)); sark*=sqrt(max(0.,1.-dis*dis/66.)); float d=min(h+p.y, sark-p.y)-step(8.,dis)*50.;
  float a=smoothstep(-.5,.6,d);
  float yuk=clamp((-p.y+sark)/(h+sark),0.,1.);
  float lam=clamp(.62-eg*.16+.5*(yuk-.5)+.25*(gur(p*.11)-.5),0.,1.);
  vec3 kr=mix(vec3(.38,.52,.8),vec3(1.),smoothstep(.12,.8,lam)); kr+=step(.985,h2(floor(p*1.5)))*.25*(.5+.5*sin(t*3.+p.x));
  for(float i=0.;i<2.;i++){ // buz sarkıtları
    float ad=i<.5?31.:17., c=floor(p.x/ad), r=h1(c*3.1+i*70.); if(r<.35) continue;
    float m=(c+.5+(h1(c+9.+i)-.5)*.6)*ad, b=(i<.5?26.:11.)*r+4., v=(p.y-1.)/b; if(v<0.||v>1.||m<8.||m>W-50.) continue;
    float w=(i<.5?3.6:2.2)*pow(1.-v,.75)*(1.+.12*sin(p.y*.9+r*9.)), dx=p.x-m, s=smoothstep(w+.5,w-.5,abs(dx))*.86;
    vec3 z=mix(vec3(.42,.68,.95),vec3(.9,.97,1.),smoothstep(w,-w,dx+w*.3)); z+=smoothstep(.9,.2,abs(dx+w*.35))*.35;
    o=vec4(z*s+o.rgb*(1.-s),s+o.a*(1.-s));
  }
  float go=smoothstep(9.,0.,p.y-sark)*step(0.,p.y)*step(0.,ic)*.35; o=vec4(o.rgb,o.a+go*(1.-o.a));
  o=vec4(kr*a+o.rgb*(1.-a),a+o.a*(1.-a));
  cikti=o*sinir(p);
}`;
FX.yildiz = `
void yildiz(inout vec3 r,vec2 g,float b,vec3 renk,float par,float hac){ // hac: ışın payı
  float d=dot(g,g); if(d>900.) return; r+=renk*par*(smoothstep(b+.45,b-.45,sqrt(d))+exp(-d/(b*b*5.))*.45);
  vec2 q=abs(g); float L=b*7.; r+=renk*par*hac*(smoothstep(L,0.,q.x)*smoothstep(.75*(1.-q.x/L)+.25,0.,q.y)+smoothstep(L,0.,q.y)*smoothstep(.75*(1.-q.y/L)+.25,0.,q.x));
}
vec3 yrenk(float r){ return r<.55?vec3(.93,.96,1.):r<.8?vec3(.68,.82,1.):vec3(1.,.87,.68); }
void main(){
  KONUM
  if(ic>70.){ cikti=vec4(0.); return; }
  float n,s; kenar(p,n,s); float asag=smoothstep(H*1.02,H*.2,p.y);
  // Gece: çok koyu, silik toz
  vec2 q=p*.011; float f=fbm(q*1.4+fbm(q+t*.012)*1.8); float gece=smoothstep(.3,.8,f)*exp(-max(n,0.)/38.)*step(0.,n)*mix(.4,1.,asag);
  vec3 r=mix(vec3(.05,.06,.17),uKoyu*.32,.4)*gece; float a=gece*.5;
  // Uzak yıldızlar: çoğu iğne ucu, azı parlak
  for(int k=0;k<3;k++){
    float hc=8.+float(k)*9.; vec2 c=floor(p/hc), g=(fract(p/hc)-.5)*hc-(vec2(h2(c+1.),h2(c+4.))-.5)*hc*.7; float m=h2(c+float(k)*31.);
    float par=pow(m,5.-float(k))*(.72+.28*sin(t*(.8+m*2.2)+m*60.))*serbest(p-g)*mix(.45,1.,asag);
    float b=.42+float(k)*.28*m, d=length(g); r+=yrenk(h2(c+12.))*par*(smoothstep(b+.6,b-.3,d)+.25*exp(-d*d*.35));
  }
  // Büyük yıldızlar: her birinin boyu, rengi, ritmi ayrı
  for(float i=0.;i<11.;i++){
    float kx=h1(i+60.), sag=step(.5,h1(i*3.+80.)); vec2 m=i<4.?vec2((i+.15+.6*kx)*W*.105,-14.-52.*h1(i+70.)):vec2(mix(-10.,W+10.,sag)+5.*(kx-.5),H*(.03+.8*(i-4.+kx)/7.));
    float bb=h1(i+90.), b=.8+1.5*bb*bb, par=.6+.4*sin(t*(.5+h1(i)*1.1)+i*2.4); yildiz(r,p-m,b,yrenk(h1(i+33.)),par,bb>.45?.8:0.);
  }
  // Takımyıldızı: Büyük Ayı
  float ol=min(W*.5,196.); vec2 k0=vec2(W-ol-8.,-74.); vec2 T[7]; T[0]=vec2(0.,.34); T[1]=vec2(.2,.1); T[2]=vec2(.36,.2); T[3]=vec2(.55,.32); T[4]=vec2(.61,.72); T[5]=vec2(.93,.8); T[6]=vec2(.97,.28);
  for(int i=0;i<7;i++){ vec2 A=k0+T[i]*vec2(ol,66.), B=k0+T[i<6?i+1:3]*vec2(ol,66.), y=normalize(B-A); float d=parca(p,A+y*6.,B-y*6.);
    r+=mix(vec3(.6,.75,1.),uAcik,.35)*(smoothstep(.95,.15,d)*.5+exp(-d*d*.12)*.06);
    yildiz(r,p-A,1.45+.75*h1(float(i)+7.),mix(vec3(1.),yrenk(h1(float(i)+20.)),.6),.85+.15*sin(t*1.3+float(i)*1.7),i==1||i==6?.8:.3); }
  // Kayan yıldız: 7 saniyede bir, üstten geçer
  float z2=t/7.+.55, ph=fract(z2)*7., e=mod(floor(z2),50.); if(ph<.95){ vec2 bas=vec2(W*(-.02+.3*h1(e)),-78.), yn=normalize(vec2(1.,.2+.12*h1(e+3.))), g=p-bas-yn*ph*300.; float u=-dot(g,yn), v=abs(dot(g,vec2(-yn.y,yn.x)));
    if(u>-2.&&u<95.&&n>0.) r+=mix(vec3(1.),vec3(.7,.84,1.),clamp(u/60.,0.,1.))*pow(1.-max(u,0.)/95.,2.)*smoothstep(1.3*(1.-u/95.)+.45,.1,v)*sin(ph/.95*3.1416); }
  float son=sinir(p); r*=son; cikti=vec4(min(r,vec3(1.)),clamp(max(a*son,max(r.r,max(r.g,r.b))),0.,1.));
}`;
FX.sakura = `
// Çiçek: beş ayrı yaprak, uçları çentikli; eğik duruş ve ışık. Dönen: renk, örtme
vec4 cicek(vec2 q,float R,float r){
  q=don(r*40.)*q; float eg=.62+.38*h1(r*91.); q.y/=eg; float l=length(q)/R; if(l>1.25) return vec4(0.);
  float a=atan(q.y,q.x), best=0.; vec3 renk=vec3(0.);
  for(float i=0.;i<5.;i++){
    float m=(i+.12*(h1(r*7.+i)-.5))*1.2566, d=mod(a-m+3.1416,6.2832)-3.1416, boy=.92+.16*h1(r*5.+i);
    float u=l/boy, w=.72*pow(max(0.,sin(min(u,1.)*2.75+.12)),.62), cent=u-1.+.17*smoothstep(.22,0.,abs(d)); // uç çentiği
    float ic=min(w-abs(d)*u*1.18,-cent*1.4); if(ic<=0.) continue;
    float ort=smoothstep(0.,.07,ic); vec2 yn=vec2(cos(m),sin(m))*don(r*40.); float lam=.5+.5*dot(yn,normalize(vec2(-.6,-.8)));
    vec3 c=mix(vec3(.86,.26,.5),vec3(1.,.76,.86),smoothstep(.08,.55,u)); c=mix(c,vec3(1.,.93,.96),smoothstep(.55,1.,u)*.8);
    c*=mix(.72,1.06,lam); c*=.86+.14*smoothstep(0.,.16,ic); c-=.07*smoothstep(.05,.0,abs(d)*u)*step(u,.8);
    renk=mix(renk,c,ort); best=max(best,ort);
  }
  float k=length(vec2(abs(mod(a*7./6.2832,1.)-.5)*.35,l-.3)); renk=mix(renk,vec3(1.,.86,.42),smoothstep(.085,.05,k)); renk=mix(renk,vec3(.72,.16,.36),smoothstep(.13,.06,l));
  return vec4(renk,best);
}
void ust(inout vec4 o,vec4 c){ o=vec4(c.rgb*c.a+o.rgb*(1.-c.a),c.a+o.a*(1.-c.a)); }
float dalY(float x){ return -9.-15.*sin(x*.011+.6)-6.*sin(x*.031)-3.*(gur(vec2(x*.09,2.))-.5); }
float dalX(float y){ return 3.+4.*sin(y*.03)+3.*sin(y*.071+1.); }
void main(){
  KONUM
  vec4 o=vec4(0.);
  if(ic<60.||p.y<H*.9){
    // Dal: sağ üst köşeden sola ve sağ kenardan aşağı, incelerek
    float u=clamp((W+16.-p.x)/(W*.78),0.,1.), kal=mix(8.5,1.1,pow(u,.75))+1.1*(gur(vec2(p.x*.12,p.y*.3))-.5);
    float y=dalY(p.x), e=(dalY(p.x+1.)-dalY(p.x-1.))*.5, d1=(p.y-y)/sqrt(1.+e*e), a1=smoothstep(.6,-.6,abs(d1)-kal)*step(W*.22,p.x);
    float v=clamp((p.y+12.)/(H*.5),0.,1.), kb=mix(6.,.8,v)*smoothstep(-17.,-3.,p.y), x0=W+dalX(p.y), d2=p.x-x0, a2=smoothstep(.6,-.6,abs(d2)-kb)*step(p.y,H*.5-12.)*step(-16.,p.y);
    float dd=a1>a2?d1/kal:d2/kb; vec3 kab=mix(vec3(.46,.3,.27),vec3(.13,.07,.09),smoothstep(-.8,.7,dd)); kab*=.75+.5*gur(vec2(p.x*.09+p.y*.4,p.y*.09+p.x*.35));
    ust(o,vec4(kab,max(a1,a2)));
    // Yan sürgünler
    for(float i=0.;i<5.;i++){ float x=W*(.36+.14*i+.05*h1(i)), y1=dalY(x); vec2 b=vec2(x-16.-14.*h1(i+3.),y1+(h1(i+6.)>.4?-1.:.7)*(16.+12.*h1(i+9.))); vec2 g=p; g.x+=3.*sin(p.y*.2); float dl=parca(g,vec2(x,y1),b); ust(o,vec4(.27,.15,.16,smoothstep(1.5,.6,dl))); }
    // Çiçekler: sağ üstte yoğun küme, uçlara doğru seyrek
    for(float i=0.;i<26.;i++){
      float r=h1(i+11.), r2=h1(i+31.), r3=h1(i+51.); vec2 m; float R;
      if(i<9.){ m=vec2(W-4.-46.*r,-8.-34.*r2+ (r*18.)); R=8.+9.*r3; }
      else if(i<20.){ float x=W*(.24+.62*(i-9.+r)/11.); m=vec2(x,dalY(x)+(r2-.6)*26.); R=5.+8.5*r3*r3+2.; }
      else { float y=H*.45*(i-20.+r)/6.; m=vec2(W+max(dalX(y)+(r2-.6)*12.,-2.),y); R=5.+5.5*r3; }
      m+=vec2(sin(t*.8+i),cos(t*.7+i*2.))*.7; vec2 g=p-m; if(dot(g,g)>R*R*2.2) continue;
      float go=smoothstep(R*1.2,R*.4,length(g-vec2(2.,3.)))*.4; if(o.a>.05) o.rgb*=1.-go;
      ust(o,cicek(g,R,r+i*.013));
    }
    // Sol üstte küçük karşılık
    for(float i=0.;i<7.;i++){ vec2 m=i<4.?vec2(-3.+15.*i,1.-8.*h1(i+75.)):vec2(-3.+3.*h1(i+73.),18.+19.*(i-4.)); float R=mix(11.,5.5,fract(i*.25))*(.8+.35*h1(i+78.)); ust(o,cicek(p-m,R,h1(i+81.))); }
  }
  // Düşen yapraklar: dönerken incelir, ışıkta parlar
  for(float i=0.;i<26.;i++){
    float z=t*(.07+.05*h1(i+200.))+h1(i+210.), ph=fract(z), r=i+mod(floor(z),40.)*1.7; float kon=h1(r+220.);
    float x=i<11.?W+8.-9.*kon:-8.+9.*kon; if(i>21.) x=W*kon; vec2 m=vec2(x+(i>21.?-26.*ph:0.)+3.*sin(t*1.1+i*2.),-40.+ph*(H+50.));
    vec2 g=p-m; if(dot(g,g)>220.) continue; g=don(t*(.8+h1(i))*(h1(i+4.)>.5?1.:-1.)+i)*g; float ce=sin(t*1.9+i*1.3); g.y/=.25+.75*abs(ce);
    float R=5.+3.8*h1(r+230.), u=(g.x+R)/(2.*R), w=R*.78*pow(max(0.,sin(clamp(u,0.,1.)*2.8+.1)),.7); float dl=min(w-abs(g.y),(1.-u-.13*smoothstep(1.6,0.,abs(g.y)))*R*2.);
    float a=smoothstep(0.,1.,dl)*smoothstep(0.,.06,ph)*smoothstep(1.,.86,ph)*serbest(m); vec3 c=mix(vec3(.93,.45,.64),vec3(1.,.87,.92),u)*(ce>0.?1.:.8); ust(o,vec4(c,a));
  }
  cikti=o*sinir(p);
}`;
FX.neon = `
// Cam tüp: d merkeze uzaklık, r yarıçap, yan ışık yönü için işaretli uzaklık
void tup(inout vec4 o,float d,float yan,float r,vec3 renk,float guc){
  float hale=exp(-max(d-r,0.)/4.)*.55+exp(-max(d-r,0.)/15.)*.26; o.rgb+=renk*hale*guc; o.a=max(o.a,hale*guc*.45);
  float a=smoothstep(r+.6,r-.4,d); if(a<=0.) return; float k=d/r;
  vec3 cam=mix(vec3(.1,.1,.13),vec3(.32,.33,.38),smoothstep(.55,1.,k)); vec3 yanik=mix(vec3(1.),renk,smoothstep(.12,.82,k)); yanik*=mix(1.12,.62,smoothstep(.72,1.,k));
  vec3 c=mix(cam,yanik,guc); c+=smoothstep(.22,.05,abs(yan/r+.52))*.5; o=vec4(c*a+o.rgb*(1.-a),a+o.a*(1.-a));
}
// Kapak: tüpün ucunu saran yuvarlak köşeli metal; nn enine, ds boyuna (artı dışarı)
void uc(inout vec4 o,float nn,float ds,float r){ vec2 q=abs(vec2(ds-3.,nn))-vec2(4.2,r+1.1)+1.6; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-1.6, a=smoothstep(.45,-.45,d); if(a<=0.) return;
  float k=nn/(r+1.1); vec3 m=mix(vec3(.46,.48,.54),vec3(.09,.09,.12),smoothstep(-.7,.8,k)); m+=smoothstep(.3,.0,abs(k+.45))*.4; m*=.8+.2*step(.9,abs(ds-3.)); o=vec4(m*a+o.rgb*(1.-a),a+o.a*(1.-a)); }
void main(){
  KONUM
  if(ic>ISIK_SON){ cikti=vec4(0.); return; }
  float n,s; kenar(p,n,s); vec4 o=vec4(0.); float S=W*.5+H;
  float tit=step(.06,h1(floor(t*17.)))*step(.5,sin(t*.9)*.5+.9)+.0; float bozuk=mix(1.,.25+.75*step(.4,h1(floor(t*22.)+5.)),step(.93,h1(floor(t*.9)+3.)));
  float nef=.93+.07*sin(t*2.1);
  // İkinci renk: iki kısa tüp, çapraz köşelerde
  float a1=clamp(s,-W*.5-H*.28,-W*.2), d1=length(vec2(s-a1,n-10.)); tup(o,d1,n-10.,2.1,uIki,nef*bozuk);
  float a2=clamp(s,W*.5+H*.30,W*.5+H*.74), d2=length(vec2(s-a2,n-8.)); tup(o,d2,n-8.,2.1,uIki,nef);
  float K1=-W*.5-H*.28,K2=-W*.2,K3=W*.5+H*.30,K4=W*.5+H*.74;
  uc(o,n-10.,s-K2,2.1); uc(o,n-10.,K1-s,2.1); uc(o,n-8.,K3-s,2.1); uc(o,n-8.,s-K4,2.1);
  // Ana tüp kartı sarar, altta iki uçta kapanır
  float al=max(0.,abs(s)-(S-W*.34)); tup(o,length(vec2(n-1.,al)),n-1.,3.1,uOrta,nef);
  uc(o,n-1.,abs(s)-(S-W*.34),3.1);
  // Taç: beş tepe değil üç; dip çizgisi kartın üst tüpü, uçlarında ikinci renkte toplar
  vec2 g=p-vec2(W*.5,0.); g.x=abs(g.x); float dt=min(parca(g,vec2(33.,-9.),vec2(43.,-46.)),min(parca(g,vec2(43.,-46.),vec2(20.,-27.)),parca(g,vec2(20.,-27.),vec2(0.,-58.)))); dt=min(dt,parca(g,vec2(0.,-9.),vec2(33.,-9.)));
  tup(o,dt,-1.2,2.4,uOrta,nef);
  tup(o,length(g-vec2(43.,-52.)),-1.2,3.2,uIki,nef); tup(o,length(g-vec2(0.,-65.)),-1.2,3.6,uIki,nef);
  // Duvar kelepçeleri
  for(float i=1.;i<5.;i++){ float m=(i<1.?W*.36:i<3.?(i==1.?-1.:1.)*(W*.5+H*.40):(i==3.?-1.:1.)*(W*.5+H*.72)); float a=smoothstep(2.6,2.,abs(s-m))*smoothstep(5.6,4.8,abs(n-1.)); o=vec4(mix(vec3(.08),vec3(.55),smoothstep(4.,-4.,n))*a+o.rgb*(1.-a),a+o.a*(1.-a)); }
  float isik=ic>0.?icson(ic)*(.17*exp(-p.y/44.)+.10*exp(-min(p.x,W-p.x)/22.)+.08*exp(-(H-p.y)/22.)):0.; { vec2 k=abs(p-vec2(W,H)*.5)-vec2(W,H)*.5+18.; isik*=smoothstep(.5,-.5,length(max(k,0.))-18.); } // kartın yuvarlak köşesinde biter
  o.rgb+=uOrta*isik*nef*(1.-o.a); o.a=max(o.a,isik*.3);
  cikti=o*sinir(p);
}`;
const fxRenk = (h, s, l) => [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) });
let efektDurdur; // aynı anda tek WebGL canvas

// ton: tema renginin tonu (0-360). Dönen işlev efekti durdurur
function efektBaslat(pf, tur, ton) {
  efektDurdur?.();
  const kart = pf.querySelector('.pf-card'), h = ton;
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
  const yedek = () => { // WebGL yok ya da kayboldu: sabit resim, tema rengine döndürülür
    const el = document.createElement('div');
    el.className = `pf-fx-sabit pf-fx-${tur}`; el.setAttribute('aria-hidden', 'true'); if (['alev', 'elektrik', 'neon'].includes(tur)) el.style.filter = `hue-rotate(${Math.round(h - 323)}deg)`; pf.appendChild(el);
    return efektDurdur = () => el.remove();
  }
  if (!gl) return yedek();
  const pr = gl.createProgram();
  for (const [tip, kod] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [gl.FRAGMENT_SHADER, FX_ONCUL + FX[tur]]]) {
    const s = gl.createShader(tip); gl.shaderSource(s, kod); gl.compileShader(s); gl.attachShader(pr, s);
  }
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(tur, ...gl.getAttachedShaders(pr).map(x => gl.getShaderInfoLog(x))); return yedek(); }
  gl.useProgram(pr);
  cv.className = 'pf-gl'; cv.setAttribute('aria-hidden', 'true'); pf.appendChild(cv);
  const u = n => gl.getUniformLocation(pr, n), uT = u('uT'), uUst = u('uUst');
  gl.uniform3fv(u('uIki'), fxRenk((h + 230) % 360, 1, .62)); gl.uniform3fv(u('uKoyu'), fxRenk((h + 8) % 360, .86, .5)); gl.uniform3fv(u('uOrta'), fxRenk(h, .9, .62)); gl.uniform3fv(u('uAcik'), fxRenk((h + 350) % 360, 1, .87));
  if (tur === 'alev') { // sıcak temada sarıdan koyu kırmızıya, diğerlerinde mora doğru koyulaşır
    const sicak = h < 50 || h > 345, mor = h + Math.max(-36, Math.min(36, 270 - h));
    const [ko, o, ac] = sicak ? [[2, .9, .27], [21, 1, .52], [47, 1, .6]] : [[mor, .8, .27], [h, .95, .58], [h + 6, 1, .85]];
    gl.uniform3fv(u('uKoyu'), fxRenk(...ko)); gl.uniform3fv(u('uOrta'), fxRenk(...o)); gl.uniform3fv(u('uAcik'), fxRenk(...ac));
  }
  let raf = 0, olcek = Math.min(devicePixelRatio || 1, 2), son = 0, ilk = 0, yavas = 0;
  const duran = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const boyutla = () => {
    if (!cv.isConnected) return dur();
    const W = kart.offsetWidth, H = kart.offsetHeight;
    if (!W) return;
    cv.width = (W + 2 * FX_YAN) * olcek; cv.height = (H + FX_UST + FX_ALT) * olcek;
    cv.style.width = W + 2 * FX_YAN + 'px'; cv.style.height = H + FX_UST + FX_ALT + 'px';
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(u('uKart'), W, H); gl.uniform1f(u('uOlcek'), olcek); gl.uniform1f(u('uBoy'), cv.height);
    ciz(son);
  }
  const ciz = ms => { gl.uniform1f(uUst, Math.max(0, 1 - kart.scrollTop / 24)); gl.uniform1f(uT, duran ? 47.7 : 20 + (ms - ilk) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3) };
  const kare = ms => {
    if (!cv.isConnected) return dur(); // kart kapandı
    raf = requestAnimationFrame(kare);
    if (!ilk) ilk = son = ms;
    const ara = ms - son;
    if (ara < 30) return; // saniyede ~30 kare yeter
    son = ms;
    // Telefon yetişemiyorsa çözünürlük düşer, hareket akıcı kalır
    if (ara > 45 && ara < 400) { if (++yavas > 12 && olcek > 1) { olcek = Math.max(1, olcek - .5); yavas = 0; return boyutla() } } else yavas = Math.max(0, yavas - .25);
    ciz(ms);
  }
  const izle = new ResizeObserver(boyutla);
  const dur = () => { cancelAnimationFrame(raf); izle.disconnect(); kart.removeEventListener('scroll', kaydi); cv.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); if (efektDurdur === dur) efektDurdur = null };
  efektDurdur = dur;
  cv.addEventListener('webglcontextlost', () => { if (efektDurdur === dur) { dur(); yedek() } });
  izle.observe(kart);
  const kaydi = () => ciz(son); if (duran) kart.addEventListener('scroll', kaydi, { passive: true });
  if (!duran) raf = requestAnimationFrame(kare);
  return dur;
}

window.ProfilFx = { turler: Object.keys(FX), baslat: efektBaslat };
}
