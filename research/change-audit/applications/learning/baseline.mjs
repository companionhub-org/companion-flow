export default {
 initial:{mastery:10,attempts:0,passed:0,reviews:0,auditCount:0},
 derived:s=>({ready:s.mastery>49}),
 jobs:{act(r,n){const s=r.s;s.auditCount+=1;s.attempts++;if(n>5)s.passed++;s.mastery=Math.min(100,s.mastery+n);r.after(7,'review')},
 review(r){r.s.reviews+=r.s.mastery>49?1:2;r.out(r.s.reviews)},
 practice(r,n){r.s.mastery=Math.min(100,r.s.mastery+n)},revise(r,n){r.s.mastery=Math.max(0,r.s.mastery-n)}}
};
