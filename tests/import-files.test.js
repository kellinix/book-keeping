const assert=require("assert"),XLSX=require("xlsx"),load=require("./load-ts");
let existing=null;
const admin={storage:{from:()=>({upload:async()=>({error:null}),remove:async()=>({error:null})})},from:()=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:existing,error:null}),insert:()=>q,single:async()=>({data:{id:"upload-a",key:"bank-statements/user-a/file"},error:null})};return q;}};
const {POST}=load("app/api/uploads/preview/route.ts",{"../../../../lib/auth":{getUserFromAuthHeader:async()=>({id:"user-a"})},"../../../../lib/profiles":{ensureProfileForUser:async()=>{}},"../../../../lib/supabaseAdmin":{supabaseAdmin:admin}});
const request=(name,data,type)=>{const form=new FormData();form.append("file",new File([data],name,{type}));return new Request("http://localhost/api/uploads/preview",{method:"POST",body:form});};
(async()=>{
 let response=await POST(request("records.csv","Date,Description,Amount\n09/10/2026,Hosting,-29.00\n","text/csv"));assert.equal(response.status,200);let json=await response.json();assert.equal(json.rows[0].Amount,"-29.00");assert.equal(json.upload.id,"upload-a");
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet([{Date:46200,Description:"Excel expense",Debit:29.5,Credit:0}]),"Records");
 response=await POST(request("records.xlsx",XLSX.write(book,{type:"buffer",bookType:"xlsx"}),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));assert.equal(response.status,200);json=await response.json();assert.equal(json.rows[0].Debit,29.5);assert.equal(json.rows[0].Date,46200);
 existing={id:"original-upload",key:"bank-statements/user-a/original"};response=await POST(request("records.csv","Date,Description,Amount\n09/10/2026,Hosting,-29.00\n","text/csv"));json=await response.json();assert.equal(json.duplicateUpload,true);assert.equal(json.upload.id,"original-upload");
 assert.equal((await POST(request("not-a-sheet.pdf","invalid","application/pdf"))).status,415);
 assert.equal((await POST(request("empty.csv","Date,Amount\n","text/csv"))).status,400);
 console.log("Actual CSV/XLSX parsing, original metadata and duplicate upload tests passed");
})().catch(e=>{console.error(e);process.exitCode=1;});
