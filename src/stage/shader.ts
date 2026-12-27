/**
 * The whole moving picture, drawn by one shader on one rectangle: the circle, the dish, the loose ingredients, the light and the steam.
 *
 * P0/P1 are the two dishes on screen while swiping, already cut out. A0/A1 are their maps: r is depth, g the cut-out, b the candle flames.
 * J is the dish's lean and squash, W a ripple (place, age, strength), Y how wobbly the circles are, H how hidden the dish is.
 * X is how far the swipe has got, O how open the order is, E how far the order has flown off, L the entrance, B candles blown out, D the dark right after.
 * G hides the dish and its shadow while it is in pieces, which are drawn on top.
 */
export const VERTEX = `#version 300 es
in vec2 a;
out vec2 v;
void main() {
  v = a * .5 + .5;
  gl_Position = vec4(a, 0, 1);
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v;
out vec4 o;
uniform sampler2D P0,A0,P1,A1;
uniform vec2 R,I,M;
uniform float t,X,B,O,tall;
uniform float V,L,E;
uniform int m0,m1;
uniform vec3 g0,g1;
uniform vec4 Q0,Q1,S0[4],S1[4],T0[4],T1[4];
uniform float F0,F1;
uniform sampler2D Z;
uniform vec2 J;
uniform vec4 W;
uniform float Y,H,D;
uniform vec2 G,C;
vec2 sv;
float h(vec2 p) {
  p=fract(p*vec2(123.34,456.21));
  p+=dot(p,p+45.32);
  return fract(p.x*p.y);
}

float ns(vec2 p) {
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);
}

float fb(vec2 p) {
  return ns(p)*.55+ns(p*2.1+9.)*.3+ns(p*4.3+3.)*.15;
}

// one dish, turned a little by the view; returns light plus how much of the dish is here
vec4 look(sampler2D P,sampler2D A,int m,vec2 q,vec2 vw,float bl,float lt) {
  vec2 w=q;
  for(int i=0;i<4;i++) {
    float z=textureLod(A,w,4.5).r;
    w=q+vw*(z-.5);
  }
  vec4 a=texture(A,w);
  a.g=clamp((a.g-.07)/.90,0.,1.);
  if(m==0) {
    float n=textureLod(A,w,3.).b;
    w.x+=(sin(t*5.+w.x*70.)+sin(t*8.3+w.x*40.)*.6)*n*.0016;
    w.y+=sin(t*6.+w.x*60.)*n*.0018;
  }
  if(m==2) {
    float ia=I.x/I.y;
    vec2 e=w*vec2(7.*ia,7.);
    float r=fb(e+vec2(0.,-t*.09))*6.28+t*.2;
    float k=smoothstep(.85,1.,a.g)*smoothstep(tall>.5?.305:.29,tall>.5?.36:.36,w.y)*smoothstep(tall>.5?.66:.70,tall>.5?.57:.58,w.y);
    w+=vec2(cos(r)/ia,sin(r))*.0085*k;
  }
  vec3 c=texture(P,w).rgb;
  if(bl>.0006) {
    c=vec3(0.);
    for(int i=0;i<9;i++)c+=texture(P,w+vec2((float(i)-4.)/4.*bl,0.)).rgb;
    c/=9.;
  }
  // a moving light: slides across the curve of the dish
  float side=(textureLod(A,w,4.).r-.35)*.5+(w.x-.5)*2.2;
  float s=exp(-pow((side-lt)*3.2,2.));
  float lum=dot(c,vec3(.3,.5,.2));
  c+=c*s*.55*a.g+vec3(1.,.95,.88)*s*lum*lum*.22*a.g;
  return vec4(min(c,vec3(1.))*smoothstep(0.,.02,a.g),a.g);
}

void place(inout vec3 bg,sampler2D P,sampler2D A,int m,float d,vec4 Q,float shown) {
  float asp=R.x/R.y,ia=I.x/I.y;
  vec2 u=vec2(sv.x,1.-sv.y);
  vec2 c=vec2(.5,.47);
  u.x-=d*(tall>.5?1.02:.86);
  float z=1.+.008*sin(t*.5);
  z*=1.-abs(d)*.12;
  z*=mix(1.,tall>.5?.62:.98,O);
  z*=mix(1.,.55,E);
  float en=1.-pow(1.-clamp(L*1.25,0.,1.),4.);
  z*=mix(.86,1.,en)*(1.-H*.45);
  u=(u-c)/z+c;
  u+=O*(tall>.5?vec2(0.,.34):vec2(.21,0.));
  u.y+=E*1.1;
  vec2 q=vec2((u.x-.5)*asp/ia+.5,u.y);
  if(asp>ia)q=vec2(u.x,(u.y-.47)*ia/asp+.47);
  vec2 vw=vec2(M.x*.026+sin(t*.5)*.010+d*.10,M.y*-.012);
  if(tall>.5)vw.x*=1.5;
  vec2 sp=vec2((q.x-.5)*ia,q.y-Q.x+.012);
  float hw=(tall>.5?.20:.29)*max(Q.w,.01);
  float lift=1.-en+E*2.;
  float sd=exp(-pow(sp.x/(hw*(1.+lift*.4)),4.)-pow(sp.y/(.020+lift*.04),2.))*.42+exp(-pow(sp.x/(hw*1.35),2.)-pow((sp.y-.01)/.06,2.))*.24;
  bg*=1.-sd*step(.1,Q.w)*shown*en*(1.-E)*(1.-H)*G.y;
  // it leans and squashes like jelly, standing on its lowest edge
  float up=Q.x-q.y;
  q.x+=J.x*up*(.6+up)*shown;
  q.y=Q.x-up*(1.+J.y);
  q.x=.5+(q.x-.5)*(1.-J.y*.55);
  vec4 k=look(P,A,m,q,vw,abs(V)*.004,mix(-1.9,2.3,smoothstep(0.,1.,L)));
  vec3 col=k.rgb;
  float a=k.a;
  if(m==0) {
    float n=textureLod(A,q,6.).b+textureLod(A,q,7.5).b;
    float f=.82+.18*sin(t*4.)*sin(t*2.7)+.1*sin(t*11.);
    float off=smoothstep(.02,.35,textureLod(A,q,1.5).b)*B;
    a*=1.-off;
    col*=1.-off;
    col*=1.-.45*D;
    bg*=1.-.55*D;
    bg+=vec3(1.,.55,.25)*n*.30*f*(1.-B);
    col+=vec3(1.,.42,.12)*n*.25*f*(1.-B)*a;
    if(B>.01) {
      float s=fb(vec2(q.x*9.*ia,q.y*5.+t*.3)),y=0.;
      for(int i=1;i<6;i++)y+=textureLod(A,q+vec2((s-.5)*.04*float(i),float(i)*.025),4.).b;
      bg+=vec3(.5)*y*s*.22*B;
    }
  }
  float fa=shown*smoothstep(0.,.35,en)*(1.-smoothstep(.55,1.,E))*(1.-H)*G.x;
  bg=mix(bg,bg*(1.-a)+col,fa);
  if(m==1) {
    float h0=(Q.y+Q.z-q.y)/(tall>.5?.17:.22);
    if(h0>-.25&&h0<1.15) {
      float x=(q.x-.5)*ia/(tall>.5?.17:.24);
      float hh=clamp(h0,0.,1.);
      float sw=(fb(vec2(hh*2.2-t*.22,3.+Q.y))-.5)*1.5*hh+(fb(vec2(hh*5.-t*.35,x*.8))-.5)*.55*hh;
      float st=0.;
      for(int i=0;i<2;i++) {
        float fi=float(i);
        float cx=(fi-.5)*.7+sw+sin(hh*4.+fi*2.-t*.4)*.14*hh;
        float wd=.07+.26*hh;
        st+=exp(-pow((x-cx)/wd,2.))*(.5+.5*sin(t*.35+fi*2.1+hh*2.));
      }
      st*=smoothstep(-.22,.18,h0)*smoothstep(1.1,.35,h0)*(.55+.6*fb(vec2(x*3.+sw*2.,hh*4.-t*.5)));
      bg+=st*.17*fa*(1.-E)*(1.-bg.b);
    }
  }
}

// loose ingredients drifting around the dish; near ones move more
void loose(inout vec3 bg,vec4 S[4],vec4 N[4],float d,float front) {
  float asp=R.x/R.y,k=tall>.5?1.:asp;
  vec2 p=vec2(sv.x-.5,1.-sv.y-.45)*vec2(k,tall>.5?1./asp:1.);
  for(int i=0;i<4;i++) {
    if(step(1.,N[i].y)!=front)continue;
    float fi=float(i),dp=N[i].y;
    float en=1.-pow(1.-clamp(L*1.5-.12*fi,0.,1.),4.);
    float sz=S[i].z*en*(1.-O)*(1.-H)*(1.-smoothstep(.5,1.1,abs(d))*.5);
    if(sz<.002)continue;
    vec2 q=p-S[i].xy*mix(.55,1.,en)*(1.+O*.8);
    q.x-=d*dp*(tall>.5?1.15:1.15);
    q+=vec2(M.x,M.y)*.022*dp;
    q.y+=sin(t*(.55+.09*fi)+fi*2.1+S[i].x*9.)*.011;
    q.x+=cos(t*.4+fi*1.7)*.006;
    float a=S[i].w+sin(t*.33+fi*1.3)*.16+d*1.5*(mod(fi,2.)*2.-1.)+(1.-en)*1.4,cs=cos(a),sn=sin(a);
    q=mat2(cs,-sn,sn,cs)*q/sz;
    if(max(abs(q.x),abs(q.y))>.5)continue;
    vec2 uv=(vec2(mod(N[i].x,4.),floor(N[i].x*.25))+q+.5)*.25;
    float lod=log2(1440.*.25/(sz*(tall>.5?R.x:R.y)));
    vec4 c=textureLod(Z,uv,max(lod,0.)+N[i].z+min(abs(V),1.)*.8);
    bg=mix(bg,c.rgb,c.a);
  }
}

float disc(vec2 c,float r,float seed) {
  float k=tall>.5?1.:R.x/R.y;
  vec2 p=(vec2(sv.x,1.-sv.y)-c)*vec2(k,tall>.5?R.y/R.x:1.);
  float a=atan(p.y,p.x);
  float w=r*(1.+.010*sin(a*2.+t*.5+seed)+.008*sin(a*3.-t*.37)+Y*(.050*sin(a*3.+t*5.)+.034*sin(a*5.-t*7.+seed)+.018*sin(a*9.+t*9.)));
  float px=1.2/(tall>.5?R.x:R.y);
  return smoothstep(px,-px,length(p)-w);
}

float ring(vec2 c,float r) {
  float k=tall>.5?1.:R.x/R.y;
  vec2 p=(vec2(sv.x,1.-sv.y)-c)*vec2(k,tall>.5?R.y/R.x:1.);
  float px=1.3/(tall>.5?R.x:R.y);
  return smoothstep(px*1.4,0.,abs(length(p)-r));
}

vec2 mid(float d,float oo) {
  float z=tall>.5?.62:.98;
  return vec2(.5+d*(tall>.5?1.02:.86),tall>.5?.455:.425)-oo*(tall>.5?vec2(0.,.34*z):vec2(.21*z,0.))-vec2(M.x,M.y)*.006;
}

void main() {
  // smaller and higher when the words need the room: C is the size, then how far down it starts
  sv=vec2((v.x-.5)/C.x+.5,1.-(1.-v.y-C.y)/C.x);
  if(W.w>0.) {
    // a ring of water runs out from where the screen was touched
    vec2 e=(v-W.xy)*vec2(R.x/R.y,1.);
    float d=length(e),g=d-W.z*.95;
    sv+=e/max(d,.001)*vec2(R.y/R.x,1.)*sin(g*34.)*exp(-g*g*70.)*W.w*.030*exp(-W.z*2.2);
  }
  float x=smoothstep(.12,.88,X);
  float en=1.-pow(1.-clamp(L*1.25,0.,1.),4.);
  float r0=tall>.5?.43:.365;
  r0*=mix(.7,1.,en)*mix(1.,tall>.5?.72:.92,O);
  vec3 wh=vec3(1.),orr=vec3(1.,.3216,0.);
  vec3 bA=g0,dA=g1,dB=g0;
  float now=step(.5,X);
  bool og=mix(g0,g1,now).b<.5;
  float ea=og?0.:E*E;
  // the circle behind this dish opens until it is the next screen, and that dish brings its own
  float gx=smoothstep(.02,.78,X),big=tall>.5?2.6:1.75;
  float rA=mix(r0,big,gx*gx);
  rA=mix(rA,big,ea);
  vec3 col=mix(bA,dA,X<.999?disc(mix(mid(0.,O),vec2(.5,.45),gx),rA,0.):1.);
  float bx=smoothstep(.45,1.,X);
  if(X>.001)col=mix(col,dB,disc(mid(1.-X,O),mix(r0*bx,big,X>.999?ea:0.),2.));
  if(og&&O>0.) {
    vec2 c=mid(now-X,O);
    float o1=smoothstep(0.,.62,O),o2=smoothstep(.38,1.,O);
    col=mix(col,wh,disc(c,mix(r0,big,o1*o1),2.));
    col=mix(col,orr,disc(c,mix(r0*o2,big,E*E),1.));
  }
  float ph=fract(t*.16),q=1.-pow(1.-ph,2.5);
  vec3 rc=og&&O>.4?orr:mix(g1,g0,now);
  float rg=ring(mid(now-X,O),r0*(1.03+q*.34))*pow(1.-ph,1.6)*.55*(1.-smoothstep(0.,.12,min(X,1.-X)))*en*(1.-smoothstep(0.,.3,E));
  col=mix(col,rc,rg);
  float r=length((sv-vec2(.5+M.x*.03,.56))*vec2(R.x/R.y,1.));
  col*=1.-.035*smoothstep(.35,1.2,r)*(1.-O);
  if(X<.999) {
    loose(col,S0,T0,-X,0.);
    place(col,P0,A0,m0,-X,Q0,F0);
  }
  if(X>.001) {
    loose(col,S1,T1,1.-X,0.);
    place(col,P1,A1,m1,1.-X,Q1,F1);
  }
  if(X<.999)loose(col,S0,T0,-X,1.);
  if(X>.001)loose(col,S1,T1,1.-X,1.);
  col=min(col,1.);
  col+=(h(sv*R+fract(t))-.5)*.006;
  o=vec4(col,1);
}`;

/** Loose pictures on top: flying ingredients, or the wheel of dishes. One small rectangle each. */
export const PIECE_VERTEX = `#version 300 es
in vec2 a;
in vec4 place;
in vec4 turn;
in vec3 cell;
uniform vec2 R;
out vec2 uv;
out float shown;
void main() {
  vec2 q=a*place.zw;
  float c=cos(turn.x),s=sin(turn.x);
  q=mat2(c,s,-s,c)*q+place.xy;
  uv=(cell.xy+a+.5)*vec2(.25,cell.z);
  shown=turn.y;
  gl_Position=vec4(q.x/R.x*2.-1.,1.-q.y/R.y*2.,0,1);
}`;

export const PIECE_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 uv;
in float shown;
uniform sampler2D Z;
out vec4 o;
void main() {
  o=texture(Z,uv);
  o.a*=shown;
}`;
