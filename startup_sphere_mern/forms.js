// Shared form definitions keep browser controls and API validation aligned.
export const passwordMin = 6;
export const passwordMax = 128;
const title=['title','Title'],body=['body','Description','area'],location=['location','Location','text',true],link=['url','Website','url',true],place=['venue','Venue','text',true],online=['url','Meeting link','url',true],start=['start','Starts','datetime-local'],stage=['stage','Stage',['Idea','Prototype','Seed','Growth','Expansion']],file=['file','Upload document','file'],note=['body','Message','area'],money=(k,l,opt=false)=>[k,l+' (USD)','money',opt]
export const scores=['Innovation','Market','Business model','Team','Execution']
export const forms={
 offer:[money('amount','Offer amount'),['equity','Equity requested (%)','percent'],['body','Message to the founder','area']],
 salary:[money('amount','Salary'),['period','Pay month','month']],
 report:[['category','Reason',['Misleading information','Harassment','Unfair hiring','Spam','Other']],['body','What happened?','area']],
 moderate:[['resolution','Decision',['Dismiss','Warn','Suspend']],['reason','Reason for the decision','area'],money('amount','Fine for suspension only',true)],
 profile:[['name','Full name'],['bio','Bio','area',true],['phone','Phone (private)','text',true],location,link,['tags','Skills or interests','text',true],['file','Avatar','image',true]],
 investor:[['org','Organization'],['type','Investor type',['Angel','Venture capital','Corporate','Seed fund','Accelerator','Other']],['focus','Investment focus','area'],['industries','Preferred industries'],['stages','Preferred stages'],money('min','Minimum',true),money('max','Maximum',true),['linkedin','LinkedIn','url',true],['paused','Pause new investment enquiries','checkbox',true],['publish','Publish my name, bio, location, website and investment details on the public web','checkbox',true]],
 startup:[['name','Startup name'],['tagline','Tagline'],body,['category','Industry'],stage,link,['file','Logo','image',true]],
 assign:[['mentor','Assigned mentor','mentors',true],['status','Incubation status',['Idea stage','Under review','Incubating','Active','Completed']]],
 acceptInvite:[['code','Private invitation code']],invite:[['email','Email','email'],['position','Position']],position:[['position','Position']],
 idea:[title,['industry','Industry'],body,['problem','Problem','area'],['solution','Proposed solution','area'],['audience','Target audience']],
 feedback:[['body','Feedback','area']],decision:[['status','Decision',['Approved','Rejected']],['body','Reason','area']],
 task:[title,body,['due','Target date','date'],['status','Progress',['Planned','In progress','Complete']]],
 review:[...scores.map((l,i)=>['s'+i,l+' • 1–10','score']),['body','Evaluation notes','area']],
 document:[title,['category','Category',['Pitch deck','Business plan','Financial','Legal','Research','Other']],['body','Description','area',true],['share','Share this pitch deck with investors during open rounds','checkbox',true],file],
 event:[title,['type','Type',['Workshop','Demo day','Networking','Webinar','Conference','Other']],body,start,['end','Ends','datetime-local'],place,online,['capacity','Seats','number']],
 connect:[title,['kind','Purpose',['Partnership','Mentorship','Project','Networking','Other']],note],
 message:[note],
 round:[title,['type','Round',['Pre-seed','Seed','Series A','Series B','Series C','Bridge','Other']],body,money('target','Target'),money('min','Minimum commitment'),money('valuation','Valuation',true),['equity','Equity (%)','percent',true],['open','Opening date','date'],['close','Closing date','date'],['status','Visibility',['Draft','Open','Closed','Cancelled']]],
 pledge:[money('amount','Commitment'),note],
 job:[title,body,['responsibilities','Responsibilities','area'],['requirements','Requirements','area'],['type','Type',['Full time','Part time','Contract','Internship','Freelance']],['level','Experience',['Entry','Junior','Mid','Senior','Lead']],location,['remote','Remote','checkbox',true],money('min','Salary from',true),money('max','Salary to',true),['close','Deadline','date'],['status','Visibility',['Draft','Published','Closed']]],
 apply:[['body','Cover letter','area'],['url','Portfolio','url',true],['file','Résumé','file']],
 meeting:[start,['duration','Duration in minutes','number'],place,online,['body','Agenda','area']],
}
