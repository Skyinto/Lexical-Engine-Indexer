const express = require('express');
const cheerio = require('cheerio');
const BM25SearchEngine = require("./bm25");


const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


const engine = new BM25SearchEngine();


app.get("/", async (req, res, next) => {
    try {
        const $ = await cheerio.fromURL('https://cheerio.js.org/docs/basics/loading/');
        res.send($.html('aside#sidebar-drawer'));
    }
    catch (err) {
        next(err);
    }
});
app.post("/documents",async (req,res)=>{
    const { url, title = "", body = "" } = req.body ?? {}

    if(
        typeof id !== "string" || !id.trim() ||
        typeof title !== "string" ||
        typeof body !== "string"
    ){
        return res.status(400).json({error:"Provide a string id, title, and body."})
    }
    engine.addDocument(id, title, body);
    res.status(201).json({id});
})
app.get("/search", (req,res)=>{
    const query = req.query.q;
    if(typeof query !== "string" || !query.trim()){
        return res.json(200).json({error: "Provide a search query in ?q="})
    }
    const res = engine.search(query).map(({docId,score,document}) => ({
        docId,
        score,
        title:document.title,
        body:document.body
    }))

    res.json({query,results})
})



app.listen(3000, () => console.log("3000 server is running"));