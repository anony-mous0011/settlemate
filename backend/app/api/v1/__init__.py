from fastapi import APIRouter
from app.api.v1.auth import router as auth_router
from app.api.v1.me import router as me_router
from app.api.v1.matches import router as matches_router
from app.api.v1.connections import router as connections_router
from app.api.v1.messages import router as messages_router
from app.api.v1.properties import router as properties_router

api_v1_router = APIRouter()
api_v1_router.include_router(auth_router)
api_v1_router.include_router(me_router)
api_v1_router.include_router(matches_router)
api_v1_router.include_router(connections_router)
api_v1_router.include_router(messages_router)
api_v1_router.include_router(properties_router)

from app.api.v1.verification import router as verification_router
from app.api.v1.admin import router as admin_router
from app.api.v1.reports import router as reports_router

api_v1_router.include_router(verification_router)
api_v1_router.include_router(admin_router)
api_v1_router.include_router(reports_router)

from app.api.v1.tenancies import router as tenancies_router
from app.api.v1.reviews import router as reviews_router
from app.api.v1.admin_rental import router as admin_rental_router

api_v1_router.include_router(tenancies_router)
api_v1_router.include_router(reviews_router)
api_v1_router.include_router(admin_rental_router)

from app.api.v1.paperwork import router as paperwork_router
from app.api.v1.admin_paperwork import router as admin_paperwork_router

api_v1_router.include_router(paperwork_router)
api_v1_router.include_router(admin_paperwork_router)

from app.api.v1.agreements import router as agreements_router

api_v1_router.include_router(agreements_router)
