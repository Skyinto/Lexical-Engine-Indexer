const stopwords = new Set([
    'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
    'any', 'are', "arent", 'as', 'at', 'be', 'because', 'been', 'before', 'being'
]);

class BM25SearchEngine {
    constructor({k1 = 1.2, b = 0.75} = {}) {
        this.k1 = k1;
        this.b = b;
        this.docs = new Map();
        this.invertedIndex = new Map();
        this.totalTokens = 0;
    }

    tokenize(text){
        return text
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, '')
            .split(/\s+/)
            .filter((token)=>token.length > 1 && !stopwords.has(token));
    }
    addDocument(id, title, body){
        if(this.docs.has(id)){
            const oldDoc = this.docs.get(id);
            this.totalTokens -= oldDoc.tokenCount;
            oldDoc.freq.forEach((frequency, t)=>{
            const val = this.invertedIndex.get(t);
            if(!val) return;
            val.delete(id);
            if(val.size === 0) this.invertedIndex.delete(t);
        });
    };
        const tokens = this.tokenize(title + ' ' + body);
        const freq = new Map();
        tokens.forEach((t)=> freq.set(t, (freq.get(t) || 0) + 1));
        this.docs.set(id, {title, body, tokenCount: tokens.length, freq});
        this.totalTokens += tokens.length;
        freq.forEach((f,t)=>{
            let posts = this.invertedIndex.get(t);
            if(!posts){
                posts = new Map();
                this.invertedIndex.set(t,posts);
            }
            posts.set(id, f);
        });
    }
    removeDocument(id){
        const doc = this.docs.get(id)
        if(!doc) return;
        this.totalTokens -= doc.tokenCount;
        doc.freq.forEach((_, t)=>{
            const postings = this.invertedIndex.get(t);
            if(!postings) return;
            postings.delete(id);
            if(postings.size === 0) this.invertedIndex.delete(t);
        })
        this.docs.delete(id);
        return true;
    }
    search(query, topN = 10){
        const queryToken = this.tokenize(query);
        const docCount = this.docs.size;
        if(docCount === 0 || queryToken.length === 0) return [];
        const avg = this.totalTokens / this.docs.size;
        const scores = new Map();

        for(const term of new Set(queryToken)){
            const postings = this.invertedIndex.get(term);
            if(!postings) continue;
            const df = postings.size;
            const idf = Math.log(1+(docCount - df + 0.5) / (df + 0.5));
            for(const [docId, freq] of postings){
                const doc = this.docs.get(docId);
                const ln = 1 - this.b + this.b * (doc.tokenCount / avg);
                const termScore = idf * ((freq * (this.k1 + 1)) / (freq + this.k1 * ln));
                scores.set(docId, (scores.get(docId) || 0) + termScore);
            }
        }
        return [...scores.entries()]
            .sort((a,b)=>b[1]-a[1])
            .slice(0, topN)
            .map(([docId, score]) => ({docId, score, document:this.docs.get(docId)}));
    }
    getDocument(id){
        return this.docs.get(id);
    }
    hasDocument(id){
        return this.docs.has(id);
    }
    getTerms(id){
        const doc  = this.docs.get(id);
        return doc ? new Map (doc.freq) : undefined;
    }
    getPostings(term){
        const [token] = this.tokenize(term);
        if(!token) return new Map();
        return new Map(this.invertedIndex.get(token) ?? []);
    }
    explain(query, docId){
        const doc = this.docs.get(docId);
        if(!doc) return undefined;
        const docCount = this.docs.size;
        const avgLength = this.totalTokens / docCount;
        const terms = [];

        for(const term of new Set(this.tokenize(query))){
            const postings = this.invertedIndex.get(term);
            const tf = doc.freq.get(term) ?? 0;
            const df = postings?.size ?? 0;
            const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
            let score = 0;
            if(tf > 0){
                const ln = 1 - this.b + this.b * (doc.tokenCount / avgLength);
                score = idf * ((tf * (this.k1 + 1)) / (tf + this.k1 * ln));
            }
            terms.push({term, tf, df, idf, score});
        }
        return {
            docId,
            score:terms.reduce((sum, t)=>sum+t.score, 0),
            terms
        }
    }
    setParameters({k1 =  this.k1, b = this.b} = {}){
        if(!Number.isFinite(k1) || k1 <= 0) throw new Error("k1 must be a positive number");
        if(!Number.isFinite(b) || b < 0 || b > 1) throw new Error("b must be a number between 0 and 1");
        this.k1 = k1;
        this.b = b;
    }
    toJSON(){
        return {
            k1:this.k1,
            b:this.b,
            documents:[...this.docs].map(([id,doc])=> ({
                id,
                title:doc.title,
                body:doc.body
            }))
        }
    }
    load(data){
        if(
            !data ||
            !Array.isArray(data.documents) ||
            !Number.isFinite(data.k1) ||
            !Number.isFinite(data.b)
        ){
            throw new Error("Invalid data format");
        }

        const restored = new BM25SearchEngine();
        restored.setParameters({k1:data.k1, b:data.b})
        for(const doc of data.documents){
            if(!doc || doc.id === undefined || typeof doc.title !== "string" || typeof doc.body !== "string"){
                throw new Error("Invalid document format");
            }
            restored.addDocument(doc.id, doc.title, doc.body);
        }
    this.k1 = restored.k1;
    this.b = restored.b;
    this.docs = restored.docs;
    this.invertedIndex = restored.invertedIndex;
    this.totalTokens = restored.totalTokens;

    return this;
    }
}

module.exports = BM25SearchEngine;