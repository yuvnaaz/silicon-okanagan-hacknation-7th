from fastapi import FastAPI

app = FastAPI(title="Hacknation API")


@app.get("/health")
async def health_check():
    return {"status": "ok"}


@app.get("/")
async def root():
    return {"message": "Hacknation backend is running"}
