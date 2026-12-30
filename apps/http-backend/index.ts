
import express from "express";
import cors from 'cors'
const app = express();

app.use(cors());
app.use(express.json())

app.get('/',(req,res)=>{
    res.status(200).json({message:"ok"});
})


app.get('/spawner-auth',async(req,res)=>{
    const {token} = req.body;
    console.log(token)
    const userToken = '7c9e6679-7425-40de-944b-e07fc1f90ae';

    if(token == userToken) res.status(200).json({message:"Success"});
    else res.status(401).json({message:"Unauthorized"});
    return;
})

app.listen(3000,()=>{
    console.log('Server is running on ',3000)
})