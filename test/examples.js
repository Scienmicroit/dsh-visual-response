const control = { key: 'a', label: '振幅', min: 0.5, max: 2, step: 0.1, value: 1 }
export const tangent = {
  type: 'interactive',
  title: '抛物线与切线',
  description: '拖动切点，观察斜率如何随横坐标变化。',
  controls: [{ key: 'x', label: '切点 x', min: -2, max: 2, step: 0.1, value: 1 }],
  content: `
const x=s.x, X=a=>300+82*a, Y=b=>236-45*b, color=dark?'#5bd4ba':'#0b8175'
const path=Array.from({length:101},(_,i)=>{const a=i/20-2.5;return (i?'L':'M')+X(a)+' '+Y(a*a)}).join(' ')
return '<svg viewBox="0 0 600 300" style="font:15px system-ui">'+
'<path d="M25 236H575M300 24V285" stroke="currentColor" opacity=".38"/>'+
'<g fill="currentColor"><text x="558" y="258">x</text><text x="281" y="28">y</text><text x="310" y="259">0</text></g>'+
'<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="3.5"/>'+
'<path d="M54 '+Y(-6*x-x*x)+' L546 '+Y(6*x-x*x)+'" fill="none" stroke="#e48c40" stroke-width="2.5"/>'+
'<circle cx="'+X(x)+'" cy="'+Y(x*x)+'" r="6" fill="#de8030" stroke="white" stroke-width="2"/>'+
'<g fill="currentColor"><text x="20" y="36">y = x²</text><text x="20" y="65">斜率 = '+(2*x).toFixed(1)+'</text></g></svg>'
`,
}
export const examples = [
  tangent,
  {
    title: '正弦函数',
    type: 'function',
    controls: [control],
    content: JSON.stringify({
      x: [-6, 6],
      y: [-3, 3],
      curves: [
        { name: 'sin(x)', expr: 'a*Math.sin(x)' },
        { name: 'cos(x)', expr: 'Math.cos(x)' },
      ],
    }),
  },
  {
    title: '学习路径',
    type: 'diagram',
    content: 'flowchart LR\n A[输入] --> B{已掌握?}\n B -->|是| C[下一节]\n B -->|否| D[复习]\n D --> B',
  },
  { title: '导数定义', type: 'formula', content: String.raw`f'(x)=\lim_{h\to 0}\frac{f(x+h)-f(x)}{h}` },
  { title: '径向波', type: 'surface', controls: [control], content: 'a*Math.sin(Math.hypot(x,y))' },
  ...['bar', 'line', 'scatter', 'pie', 'radar'].map((kind) => ({
    title: '样例 ' + kind,
    type: 'chart',
    content: JSON.stringify({
      kind,
      labels: ['甲', '乙', '丙', '丁'],
      series: [
        {
          name: '示例',
          data:
            kind === 'scatter'
              ? [
                  [1, 3],
                  [2, 6],
                  [5, 8],
                ]
              : [3, 6, 8, 7],
        },
      ],
    }),
  })),
  {
    title: '步进演示',
    type: 'interactive',
    frames: 5,
    fps: 2,
    controls: [control],
    content:
      'return "<h2>Step "+frame+"</h2><span data-action=\'a\' data-value=\'2\'>"+s.a+"</span><button type=submit data-action=a data-value=1 onclick=alert(1)>复原</button><button data-action=other data-value=2>未知</button><button disabled data-action=a data-value=2>禁止</button>"',
  },
]

export const sort = {
  type: 'interactive',
  title: '快速排序 · 分区与递归',
  description: '蓝色为待处理区间，橙色为基准元素，绿色为已归位元素。',
  numbers: [5, 2, 8, 1, 4, 7, 3, 6],
  frames: 19,
  fps: 1,
  content: `
const a=s.numbers.slice(), steps=[], done=new Set()
function record(l,r,note,pivot=-1) {
  steps.push({list:a.slice(),l,r,pivot,note,done:new Set(done)})
}
function swap(i,j){[a[i],a[j]]=[a[j],a[i]]}
function sort(l,r) {
  if(l>r)return
  if(l===r){done.add(l);return}
  const pivot=a[r]
  record(l,r,'选取基准值 '+pivot,r)
  let i=l
  for(let j=l;j<r;j++){
    if(a[j]<=pivot){
      swap(i,j)
      record(l,r,'将 '+a[i]+' 放入左分区',r)
      i++
    }
  }
  swap(i,r);done.add(i)
  record(l,r,'基准值 '+pivot+' 已归位',i)
  sort(l,i-1);sort(i+1,r)
}
sort(0,a.length-1)
record(0,a.length-1,'排序完成')
const k=Math.min(frame,steps.length-1),step=steps[k]
const lo=Math.min(0,...a),hi=Math.max(0,...a),scale=190/(hi-lo||1)
const baseline=45+hi*scale,w=580/a.length
const bars=step.list.map((v,i)=>{
 const x=30+i*w, h=Math.abs(v)*scale, y=baseline-Math.max(0,v)*scale
 const color=step.done.has(i)?'#16987f':i===step.pivot?'#e58c3b':i>=step.l&&i<=step.r?'#5784d5':'#a3aebd'
 return '<rect rx="4" x="'+(x+w*.1)+'" width="'+w*.8+'" y="'+y+'" height="'+Math.max(1,h)+'" fill="'+color+'"/><text x="'+(x+w/2)+'" y="'+(v>=0?y-9:y+h+18)+'" text-anchor="middle" font-size="'+Math.min(19,w*.48)+'" fill="currentColor">'+v+'</text>'
}).join('')
return '<svg data-frames="'+steps.length+'" viewBox="0 0 640 320">'+bars+'<text x="320" y="300" text-anchor="middle" font-size="18" fill="currentColor">'+step.note+'</text></svg>'
`,
}
