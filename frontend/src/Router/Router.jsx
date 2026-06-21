import { createBrowserRouter } from "react-router-dom";
import MainLayout from "../layout/MainLayout";
import { ErrorPage } from "../pages/ErrorPage/ErrorPage";
import Home from "../pages/Home/Home";
import Trees from "../pages/Trees/Trees";
import Expenses from "../pages/Expenses/Expenses";
import Sync from "../pages/Sync/Sync";
import Settings from "../pages/Settings/Settings";

const myCreatedRoute =  createBrowserRouter([
    {
        path : "/",
        element : <MainLayout></MainLayout>,
        errorElement: <ErrorPage></ErrorPage>,
        children : [
            {
                path : "/",
                element: <Home></Home>,
            },
            {
                path : "/trees",
                element: <Trees></Trees>,
            },
            {
                path : "/expenses",
                element: <Expenses></Expenses>,
            },
            {
                path : "/sync",
                element: <Sync></Sync>,
            },
            {
                path : "/settings",
                element: <Settings></Settings>,
            }
        ]
    }
])

export default myCreatedRoute